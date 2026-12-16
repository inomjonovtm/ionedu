"""O'quvchi ko'rsatkichlari: davomat, topshiriqlar bahosi, testlar, kurslar.
Tyutor kabineti, hisobotlar va xavf ostidagi o'quvchilarni aniqlash uchun."""
from django.db.models import Avg, Count, Q, FloatField
from django.db.models.functions import Cast
from django.utils import timezone

from .models import Attendance, Submission, Assignment, ClassMembership, TutorNote

# Xavf chegaralari
LOW_SCORE = 60        # o'rtacha ball % dan past
LOW_ATTENDANCE = 75   # davomat % dan past
MANY_MISSING = 3      # muddati o'tgan topshirilmagan ishlar


def _pct(a, b):
    return round(a / b * 100, 1) if b else None


def student_metrics(student_ids, since=None, tutor=None):
    """{student_id: {...}} — `since` (datetime) berilsa, davr bo'yicha hisoblanadi."""
    ids = list(student_ids)
    out = {sid: {
        'attendance': {'total': 0, 'present': 0, 'absent': 0, 'late': 0, 'excused': 0, 'rate': None},
        'avg_score': None, 'graded': 0, 'submitted': 0, 'missing': 0,
        'tests_avg': None, 'tests_count': 0,
        'course_progress': None, 'courses': 0,
        'notes_open': 0, 'notes': 0,
        'classes': 0,
        'risk': False, 'risk_reasons': [],
    } for sid in ids}
    if not ids:
        return out

    # --- davomat
    att = Attendance.objects.filter(student_id__in=ids)
    if since:
        att = att.filter(date__gte=since.date() if hasattr(since, 'date') else since)
    for r in att.values('student_id').annotate(
            total=Count('id'),
            present=Count('id', filter=Q(status='present')),
            absent=Count('id', filter=Q(status='absent')),
            late=Count('id', filter=Q(status='late')),
            excused=Count('id', filter=Q(status='excused'))):
        a = out[r['student_id']]['attendance']
        a.update({k: r[k] for k in ('total', 'present', 'absent', 'late', 'excused')})
        a['rate'] = _pct(r['total'] - r['absent'], r['total'])

    # --- topshiriqlar
    subs = Submission.objects.filter(student_id__in=ids)
    if since:
        subs = subs.filter(submitted_at__gte=since)
    for r in subs.values('student_id').annotate(n=Count('id')):
        out[r['student_id']]['submitted'] = r['n']
    graded = subs.filter(score__isnull=False)
    for r in graded.values('student_id').annotate(
            n=Count('id'),
            avg=Avg(Cast('score', FloatField()) * 100.0 / Cast('assignment__max_score', FloatField()))):
        out[r['student_id']]['graded'] = r['n']
        out[r['student_id']]['avg_score'] = round(r['avg'], 1) if r['avg'] is not None else None

    # --- muddati o'tgan, topshirilmagan ishlar
    pairs = list(ClassMembership.objects.filter(student_id__in=ids)
                 .values_list('student_id', 'classroom_id', 'joined_at'))
    by_class = {}
    for sid, cid, joined in pairs:
        by_class.setdefault(cid, []).append((sid, joined))
        out[sid]['classes'] += 1
    past = Assignment.objects.filter(kind='assignment', classroom_id__in=list(by_class),
                                     due_at__lt=timezone.now())
    if since:
        past = past.filter(due_at__gte=since)
    past = list(past.values_list('id', 'classroom_id', 'due_at'))
    done = set(Submission.objects.filter(student_id__in=ids, assignment_id__in=[p[0] for p in past])
               .values_list('student_id', 'assignment_id'))
    for aid, cid, due in past:
        for sid, joined in by_class.get(cid, []):
            # Sinfga qo'shilishidan oldin muddati tugagan ishlar qarzdorlik hisoblanmaydi
            if due >= joined and (sid, aid) not in done:
                out[sid]['missing'] += 1

    # --- testlar
    from apps.tests.models import TestAttempt
    att_q = TestAttempt.objects.filter(student_id__in=ids, finished_at__isnull=False)
    if since:
        att_q = att_q.filter(finished_at__gte=since)
    for r in att_q.values('student_id').annotate(n=Count('id'), avg=Avg('score_percent')):
        out[r['student_id']]['tests_count'] = r['n']
        out[r['student_id']]['tests_avg'] = round(r['avg'], 1) if r['avg'] is not None else None

    # --- kurslar
    from apps.courses.models import Enrollment
    for r in Enrollment.objects.filter(student_id__in=ids).values('student_id').annotate(
            n=Count('id'), avg=Avg('progress_percent')):
        out[r['student_id']]['courses'] = r['n']
        out[r['student_id']]['course_progress'] = round(r['avg'], 1) if r['avg'] is not None else None

    # --- tyutor qaydlari
    notes = TutorNote.objects.filter(student_id__in=ids)
    if tutor is not None and tutor.role != 'admin':
        notes = notes.filter(tutor=tutor)
    if since:
        notes = notes.filter(created_at__gte=since)
    for r in notes.values('student_id').annotate(n=Count('id'), o=Count('id', filter=Q(status='open'))):
        out[r['student_id']]['notes'] = r['n']
        out[r['student_id']]['notes_open'] = r['o']

    # --- xavf
    for m in out.values():
        reasons = []
        if m['avg_score'] is not None and m['avg_score'] < LOW_SCORE:
            reasons.append(f"Past o'zlashtirish ({m['avg_score']}%)")
        if m['tests_avg'] is not None and m['tests_avg'] < LOW_SCORE:
            reasons.append(f"Test natijalari past ({m['tests_avg']}%)")
        rate = m['attendance']['rate']
        if rate is not None and rate < LOW_ATTENDANCE:
            reasons.append(f"Dars qoldirish ({m['attendance']['absent']} marta)")
        if m['missing'] >= MANY_MISSING:
            reasons.append(f"{m['missing']} ta topshiriq bajarilmagan")
        m['risk_reasons'] = reasons
        m['risk'] = bool(reasons)
    return out
