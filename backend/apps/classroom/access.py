"""Kim nimani ko'ra oladi — classroom ilovasining barcha ruxsat qoidalari shu yerda."""
from django.contrib.auth import get_user_model
from django.db.models import Q

from .models import Classroom, ClassMembership, TutorStudent

User = get_user_model()


def is_admin(u):
    return bool(u and u.is_authenticated and (u.role == 'admin' or u.is_superuser))


def is_tutor(u):
    return bool(u and u.is_authenticated and (u.role == 'tutor' or is_admin(u)))


def is_staff_role(u):
    return bool(u and u.is_authenticated and (u.role in ('teacher', 'tutor', 'admin') or u.is_superuser))


def tutee_qs(u):
    """Tyutorga biriktirilgan o'quvchilar. Admin — barcha o'quvchilarni ko'radi."""
    if is_admin(u):
        return User.objects.filter(role='student')
    return User.objects.filter(tutor_links__tutor=u).distinct()


def tutee_ids(u):
    return set(tutee_qs(u).values_list('id', flat=True))


def visible_classroom_ids(u):
    """Foydalanuvchi ko'ra oladigan sinf/guruhlar id'lari (subquery sifatida)."""
    if is_admin(u):
        return Classroom.objects.values('id')
    if u.role == 'tutor':
        return ClassMembership.objects.filter(student__tutor_links__tutor=u).values('classroom_id')
    if u.role == 'teacher':
        return Classroom.objects.filter(
            Q(teacher=u) | Q(memberships__student=u)).values('id')
    return ClassMembership.objects.filter(student=u).values('classroom_id')


def can_manage_class(u, classroom):
    return is_admin(u) or classroom.teacher_id == u.id


def is_member(u, classroom):
    return ClassMembership.objects.filter(classroom=classroom, student=u).exists()


def can_view_class(u, classroom):
    if can_manage_class(u, classroom) or is_member(u, classroom):
        return True
    if u.role == 'tutor':
        return ClassMembership.objects.filter(classroom=classroom, student__tutor_links__tutor=u).exists()
    return False


def can_view_student(u, student):
    """O'quvchi ma'lumotlarini (davomat, baholar) ko'rish huquqi."""
    if is_admin(u) or u.id == student.id:
        return True
    if u.role == 'tutor':
        return TutorStudent.objects.filter(tutor=u, student=student).exists()
    if u.role == 'teacher':
        return ClassMembership.objects.filter(classroom__teacher=u, student=student).exists()
    return False


def contact_ids(u):
    """Xabar yozish mumkin bo'lgan foydalanuvchilar (tavsiya etilgan kontaktlar)."""
    ids = set()
    if u.role == 'student':
        ids |= set(Classroom.objects.filter(memberships__student=u).values_list('teacher_id', flat=True))
        ids |= set(TutorStudent.objects.filter(student=u).values_list('tutor_id', flat=True))
    elif u.role == 'teacher':
        my_students = ClassMembership.objects.filter(classroom__teacher=u).values_list('student_id', flat=True)
        ids |= set(my_students)
        ids |= set(TutorStudent.objects.filter(student_id__in=list(my_students)).values_list('tutor_id', flat=True))
        ids |= set(User.objects.filter(role='admin').values_list('id', flat=True))
    elif u.role == 'tutor':
        tutees = list(TutorStudent.objects.filter(tutor=u).values_list('student_id', flat=True))
        ids |= set(tutees)
        ids |= set(Classroom.objects.filter(memberships__student_id__in=tutees).values_list('teacher_id', flat=True))
        ids |= set(User.objects.filter(role='admin').values_list('id', flat=True))
    else:  # admin
        ids |= set(User.objects.filter(role__in=('tutor', 'teacher')).values_list('id', flat=True))
    ids.discard(u.id)
    return ids
