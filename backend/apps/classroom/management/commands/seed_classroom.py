# -*- coding: utf-8 -*-
"""
Classroom + Tyutor kabineti uchun demo ma'lumot.

    python manage.py seed_demo        # (avval) asosiy demo foydalanuvchilar
    python manage.py seed_classroom   # sinf, guruh, topshiriqlar, davomat, tyutor

Yaratiladi:
  * Tyutor:   tutor@ionedu.uz / demo1234
  * "9-A sinf" (maktab) va "211-guruh" (universitet) — birinchi o'qituvchiga
  * topshiriqlar, javoblar, baholar, 4 haftalik davomat, tyutor qaydlari,
    murojaatlar va xabarlar
Qayta ishga tushirilsa, avvalgi demo sinflar o'chirilib qayta yaratiladi.
"""
import datetime
import random

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone

from apps.classroom.models import (
    Classroom, ClassMembership, Assignment, Submission, Attendance,
    TutorStudent, TutorNote, Appeal, Message,
)

User = get_user_model()
PASSWORD = 'demo1234'
DEMO_CODES = ('DEMO9A', 'DEMO211')

SCHOOL_TASKS = [
    ("O'zbekiston xaritasida viloyatlarni belgilash", "Kontur xaritaga 12 viloyat va Qoraqalpog'iston markazlarini yozing."),
    ("Iqlim mintaqalari jadvali", "Darslikdagi 7-mavzu asosida jadval to'ldiring."),
    ("Daryolar haqida taqdimot", "Amudaryo yoki Sirdaryo haqida 5–7 slayd."),
    ("Nazorat ishi: Litosfera", "Savollarga yozma javob bering."),
]
UNI_TASKS = [
    ("GIS: raqamli xarita yaratish", "QGIS'da tumaningiz xaritasini tuzing va .png ko'rinishida yuklang."),
    ("Kurs ishi rejasi", "Mavzu, maqsad va adabiyotlar ro'yxati (kamida 10 ta)."),
    ("Seminar: Aholi geografiyasi", "Berilgan statistika asosida tahlil yozing (2 bet)."),
    ("Laboratoriya ishi №3", "Topografik xaritada masofa va balandlikni aniqlash."),
]
FACULTIES = ['Geografiya fakulteti', 'Ekologiya va GIS', 'Turizm yo\'nalishi']
FIRST_NAMES = ['Aziza', 'Jasur', 'Madina', 'Sardor', 'Nilufar', 'Bekzod', 'Dilshoda', 'Otabek',
               'Malika', 'Jahongir', 'Sevara', 'Shohruh', 'Kamola', 'Doniyor', 'Zarina', 'Akmal']
LAST_NAMES = ['Karimova', 'Rahimov', 'Tojiyeva', 'Yusupov', 'Ergasheva', 'Nazarov', 'Saidova',
              'Qodirov', 'Aliyeva', 'Ismoilov', 'Xolmatova', 'Abdullayev', 'Mirzayeva']


class Command(BaseCommand):
    help = "Classroom va Tyutor kabineti uchun demo ma'lumot"

    @transaction.atomic
    def handle(self, *args, **opts):
        if not settings.DEBUG:
            raise CommandError("Bu buyruq faqat DEBUG=True (lokal) muhitda ishlaydi — "
                               "production bazaga soxta ma'lumot yozilmasin.")
        random.seed(42)
        teacher = User.objects.filter(role='teacher').order_by('id').first()
        if not teacher:
            teacher = User.objects.create_user(email='teacher@ionedu.uz', password=PASSWORD,
                                               full_name='Demo O\'qituvchi', role='teacher', is_verified=True)

        # Mavjud (haqiqiy) o'quvchilarga tegmaymiz — alohida demo-* o'quvchilar yaratiladi
        def demo_student(i, level):
            email = f'demo-student{i:02d}@ionedu.uz'
            first = FIRST_NAMES[i % len(FIRST_NAMES)]
            last = LAST_NAMES[(i * 7) % len(LAST_NAMES)]
            s = User.objects.filter(email=email).first() or User.objects.create_user(
                email=email, password=PASSWORD, full_name=f'{first} {last}', role='student', is_verified=True)
            s.role = 'student'
            s.edu_level = level
            if level == 'school':
                s.grade, s.study_group, s.school = 9, '9-A', '1-IDUM'
                s.parent_name = f'{last} (ota-onasi)'
                s.parent_phone = f'+99890{1000000 + i * 7919}'
            else:
                s.grade, s.study_group = 2, '211'
                s.school = "O'zbekiston Milliy universiteti"
                s.faculty = FACULTIES[i % len(FACULTIES)]
            s.save()
            return s

        school_st = [demo_student(i, 'school') for i in range(1, 13)]
        uni_st = [demo_student(i, 'university') for i in range(13, 25)]

        tutor, created = User.objects.get_or_create(
            email='tutor@ionedu.uz',
            defaults={'username': 'tutor@ionedu.uz', 'full_name': 'Dilnoza Karimova', 'role': 'tutor',
                      'is_verified': True, 'specialty': "Akademik tyutor", 'school': "1-IDUM va O'zMU"})
        if created:
            tutor.set_password(PASSWORD)
            tutor.save()

        Classroom.objects.filter(code__in=DEMO_CODES).delete()
        c1 = Classroom.objects.create(teacher=teacher, name='9-A sinf', subject='Geografiya', edu_level='school',
                                      grade=9, institution='1-IDUM', code='DEMO9A', color='green',
                                      description="9-sinf geografiya darslari: topshiriqlar va e'lonlar shu yerda.")
        c2 = Classroom.objects.create(teacher=teacher, name='211-guruh', subject='Kartografiya va GIS',
                                      edu_level='university', grade=2, institution="O'zMU",
                                      faculty='Geografiya fakulteti', code='DEMO211', color='blue')
        now = timezone.now()
        stats = {'subs': 0, 'att': 0}

        def fill(c, members, tasks):
            for s in members:
                ClassMembership.objects.get_or_create(classroom=c, student=s)
            ClassMembership.objects.filter(classroom=c).update(joined_at=now - datetime.timedelta(days=40))
            Assignment.objects.create(classroom=c, created_by=teacher, kind='announcement',
                                      title="Xush kelibsiz!", description="Barcha topshiriqlar muddatida topshirilsin. Savollar bo'lsa — Xabarlar bo'limiga yozing.")
            Assignment.objects.create(classroom=c, created_by=teacher, kind='material',
                                      title="Qo'shimcha o'quv materiali", link='https://uz.wikipedia.org/wiki/Geografiya')
            weak = set(random.sample([m.id for m in members], k=max(1, len(members) // 5)))
            for i, (title, desc) in enumerate(tasks):
                due = now + datetime.timedelta(days=[-20, -10, -3, 6][i])
                a = Assignment.objects.create(classroom=c, created_by=teacher, kind='assignment', title=title,
                                              description=desc, due_at=due, max_score=100)
                for s in members:
                    is_weak = s.id in weak
                    if due > now and random.random() < 0.6:
                        continue
                    if random.random() < (0.45 if is_weak else 0.08):
                        continue  # topshirmagan
                    sub = Submission.objects.create(
                        assignment=a, student=s, text="Bajarilgan ish ilova qilindi.",
                        submitted_at=min(now, due - datetime.timedelta(hours=random.randint(-30, 72))))
                    if due < now:
                        sub.score = random.randint(25, 58) if is_weak else random.randint(62, 100)
                        sub.feedback = "Yaxshi!" if sub.score >= 80 else "Xatolar ustida ishlang."
                        sub.graded_at = due + datetime.timedelta(days=1)
                        sub.graded_by = teacher
                        sub.save()
                    stats['subs'] += 1
            # 4 hafta davomat (ish kunlari)
            day = timezone.localdate() - datetime.timedelta(days=28)
            while day <= timezone.localdate():
                if day.weekday() < 5:
                    for s in members:
                        r = random.random()
                        weak_s = s.id in weak
                        st = ('absent' if r < (0.3 if weak_s else 0.04) else
                              'late' if r < (0.4 if weak_s else 0.09) else
                              'excused' if r < (0.43 if weak_s else 0.11) else 'present')
                        Attendance.objects.create(classroom=c, student=s, date=day, status=st, marked_by=teacher)
                        stats['att'] += 1
                day += datetime.timedelta(days=1)

        fill(c1, school_st, SCHOOL_TASKS)
        fill(c2, uni_st, UNI_TASKS)

        # Tyutorga o'quvchilarni biriktirish (har ikki guruhdan)
        tutees = school_st[:8] + uni_st[:8]
        for s in tutees:
            TutorStudent.objects.get_or_create(tutor=tutor, student=s)
        TutorNote.objects.filter(tutor=tutor).delete()
        samples = [
            ('talk', "O'qish rejasini muhokama qildik", "Haftalik reja tuzildi, har juma natijani ko'rib chiqamiz."),
            ('problem', "Darslarni tez-tez qoldirmoqda", "Sababi: uzoq yashaydi, transport muammosi. Ma'muriyatga yozildi."),
            ('advice', "Imtihonga tayyorgarlik bo'yicha maslahat", "Testlar bo'limidagi mashqlarni har kuni 20 daqiqa ishlash tavsiya etildi."),
            ('parent', "Onasi bilan telefon orqali suhbat", "Davomat va baholar haqida ma'lumot berildi, nazoratni kuchaytirishga kelishildi."),
        ]
        for i, s in enumerate(tutees[:8]):
            kind, title, text = samples[i % len(samples)]
            TutorNote.objects.create(tutor=tutor, student=s, kind=kind, title=title, text=text,
                                     status='resolved' if i % 3 == 0 else 'open',
                                     follow_up=timezone.localdate() + datetime.timedelta(days=i + 1) if i % 3 else None)

        Appeal.objects.filter(author__in=tutees, subject__startswith='[demo]').delete()
        Appeal.objects.create(author=tutees[0], target='tutor', recipient=tutor, category='problem',
                              subject="[demo] Matematikadan qiynalyapman",
                              text="Oxirgi mavzularni tushunmadim, qo'shimcha dars bo'lsa yaxshi bo'lardi.")
        Appeal.objects.create(author=tutees[-1], target='admin', category='suggestion',
                              subject="[demo] Kutubxona ish vaqtini uzaytirish",
                              text="Imtihon davrida kutubxona 20:00 gacha ishlasa, talabalar uchun qulay bo'lardi.")

        Message.objects.filter(Q(sender=tutor) | Q(recipient=tutor)).delete()
        Message.objects.create(sender=tutor, recipient=tutees[1], text="Salom! Ertaga 14:00 da suhbatlashamizmi?")
        Message.objects.create(sender=tutees[1], recipient=tutor, text="Assalomu alaykum, albatta, kelaman.")
        Message.objects.create(sender=tutor, recipient=teacher,
                               text=f"Ustoz, {tutees[0].display_name} bo'yicha qo'shimcha dars imkoni bormi?")

        self.stdout.write(self.style.SUCCESS(
            f"Tayyor: 2 ta sinf/guruh, {stats['subs']} ta javob, {stats['att']} ta davomat yozuvi, "
            f"{len(tutees)} ta o'quvchi tyutorga biriktirildi.\n"
            f"  Tyutor:      tutor@ionedu.uz / {PASSWORD}\n"
            f"  O'qituvchi:  {teacher.email} (sinf kodlari: DEMO9A, DEMO211)"))
