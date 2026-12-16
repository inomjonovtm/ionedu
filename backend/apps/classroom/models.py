"""Classroom (sinf / guruh), topshiriqlar, davomat, tyutor kabineti,
murojaatlar va ichki xabarlar.

Maktab ta'limida o'qituvchi "sinf" yaratadi, universitetda esa "guruh" —
ikkalasi ham bitta Classroom modeli, farqi `edu_level` maydonida.
"""
import secrets
import string

from django.conf import settings
from django.db import models
from django.utils import timezone

EDU_LEVELS = (
    ('school', 'Maktab'),
    ('university', 'Universitet'),
)

CODE_ALPHABET = ''.join(c for c in string.ascii_uppercase + string.digits if c not in 'O0I1L')


def generate_class_code(length=6):
    return ''.join(secrets.choice(CODE_ALPHABET) for _ in range(length))


class Classroom(models.Model):
    COLORS = (
        ('green', 'Yashil'), ('blue', "Ko'k"), ('amber', 'Sariq'),
        ('red', 'Qizil'), ('violet', 'Binafsha'), ('teal', 'Moviy'),
    )

    teacher = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name='taught_classrooms')
    name = models.CharField(max_length=120, help_text="Masalan: 9-A sinf yoki 211-guruh")
    subject = models.CharField(max_length=120, blank=True, default='')
    description = models.TextField(blank=True, default='')
    edu_level = models.CharField(max_length=12, choices=EDU_LEVELS, default='school')
    grade = models.PositiveSmallIntegerField(null=True, blank=True,
                                             help_text="Maktabda sinf (1–11), universitetda kurs (1–6)")
    institution = models.CharField(max_length=200, blank=True, default='',
                                   help_text="Maktab yoki OTM nomi")
    faculty = models.CharField(max_length=160, blank=True, default='')
    code = models.CharField(max_length=8, unique=True, db_index=True)
    color = models.CharField(max_length=10, choices=COLORS, default='green')
    is_archived = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    students = models.ManyToManyField(settings.AUTH_USER_MODEL, through='ClassMembership',
                                      related_name='classrooms', blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.code:
            code = generate_class_code()
            while Classroom.objects.filter(code=code).exists():
                code = generate_class_code()
            self.code = code
        super().save(*args, **kwargs)

    @property
    def kind_label(self):
        return 'Sinf' if self.edu_level == 'school' else 'Guruh'


class ClassMembership(models.Model):
    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name='memberships')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name='class_memberships')
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('classroom', 'student')
        ordering = ['student__full_name']


class Assignment(models.Model):
    KIND_CHOICES = (
        ('assignment', 'Topshiriq'),
        ('material', 'Material'),
        ('announcement', "E'lon"),
    )

    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name='assignments')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                   null=True, blank=True, related_name='created_assignments')
    kind = models.CharField(max_length=14, choices=KIND_CHOICES, default='assignment')
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default='')
    attachment = models.FileField(upload_to='classroom/assignments/', null=True, blank=True)
    link = models.URLField(blank=True, default='')
    due_at = models.DateTimeField(null=True, blank=True)
    max_score = models.PositiveSmallIntegerField(default=100)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.title


class Submission(models.Model):
    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name='submissions')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name='class_submissions')
    text = models.TextField(blank=True, default='')
    file = models.FileField(upload_to='classroom/submissions/', null=True, blank=True)
    link = models.URLField(blank=True, default='')
    submitted_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    score = models.PositiveSmallIntegerField(null=True, blank=True)
    feedback = models.TextField(blank=True, default='')
    graded_at = models.DateTimeField(null=True, blank=True)
    graded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                  null=True, blank=True, related_name='+')

    class Meta:
        unique_together = ('assignment', 'student')
        ordering = ['-submitted_at']

    @property
    def is_late(self):
        due = self.assignment.due_at
        return bool(due and self.submitted_at and self.submitted_at > due)

    @property
    def status(self):
        return 'graded' if self.score is not None else 'submitted'

    @property
    def percent(self):
        if self.score is None or not self.assignment.max_score:
            return None
        return round(self.score / self.assignment.max_score * 100, 1)


class Attendance(models.Model):
    STATUS_CHOICES = (
        ('present', 'Keldi'),
        ('absent', 'Kelmadi'),
        ('late', 'Kechikdi'),
        ('excused', 'Sababli'),
    )

    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name='attendance')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name='attendance_records')
    date = models.DateField(default=timezone.localdate)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='present')
    note = models.CharField(max_length=200, blank=True, default='')
    marked_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                  null=True, blank=True, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('classroom', 'student', 'date')
        ordering = ['-date']


class TutorStudent(models.Model):
    """O'quvchini tyutorga biriktirish."""
    tutor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='tutees')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='tutor_links')
    assigned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('tutor', 'student')
        ordering = ['student__full_name']


class TutorNote(models.Model):
    """Individual ishlash: suhbat, aniqlangan muammo, maslahat, ota-ona bilan aloqa."""
    KIND_CHOICES = (
        ('talk', 'Individual suhbat'),
        ('problem', 'Muammo'),
        ('advice', 'Maslahat'),
        ('parent', "Ota-ona bilan aloqa"),
    )
    STATUS_CHOICES = (
        ('open', 'Ochiq'),
        ('resolved', 'Hal qilindi'),
    )

    tutor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='tutor_notes')
    student = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                related_name='tutor_notes_about')
    kind = models.CharField(max_length=10, choices=KIND_CHOICES, default='talk')
    title = models.CharField(max_length=200)
    text = models.TextField(blank=True, default='')
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default='open')
    follow_up = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']


class Appeal(models.Model):
    """Murojaat: muammo, taklif yoki savol — tyutorga, o'qituvchiga yoki ma'muriyatga."""
    TARGET_CHOICES = (
        ('tutor', 'Tyutor'),
        ('teacher', "O'qituvchi"),
        ('admin', "Ma'muriyat"),
    )
    CATEGORY_CHOICES = (
        ('problem', 'Muammo'),
        ('suggestion', 'Taklif'),
        ('question', 'Savol'),
    )
    STATUS_CHOICES = (
        ('new', 'Yangi'),
        ('in_progress', "Ko'rib chiqilmoqda"),
        ('resolved', 'Hal qilindi'),
    )

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='appeals')
    target = models.CharField(max_length=10, choices=TARGET_CHOICES, default='tutor')
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                  null=True, blank=True, related_name='received_appeals')
    category = models.CharField(max_length=12, choices=CATEGORY_CHOICES, default='problem')
    subject = models.CharField(max_length=200)
    text = models.TextField()
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default='new')
    response = models.TextField(blank=True, default='')
    responded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL,
                                     null=True, blank=True, related_name='+')
    responded_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class Message(models.Model):
    """Ichki yozishma: o'quvchi ↔ o'qituvchi ↔ tyutor ↔ ma'muriyat."""
    sender = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='sent_messages')
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE,
                                  related_name='received_messages')
    text = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']
