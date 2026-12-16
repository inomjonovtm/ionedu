"""Tyutor kabineti API — o'quvchilarni individual kuzatish, davomat, o'zlashtirish,
individual ishlash qaydlari, ota-onalar bilan aloqa va hisobotlar."""
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, viewsets
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from apps.notifications.utils import notify
from .access import is_admin, tutee_qs, tutee_ids
from .metrics import student_metrics
from .models import (
    TutorStudent, TutorNote, Attendance, Submission, ClassMembership, Classroom, Appeal,
)
from .serializers import (
    StudentBriefSerializer, TutorNoteSerializer, AttendanceSerializer, SubmissionSerializer,
    AppealSerializer,
)

User = get_user_model()


class IsTutor(BasePermission):
    def has_permission(self, request, view):
        u = request.user
        return bool(u and u.is_authenticated and (u.role in ('tutor', 'admin') or u.is_superuser))


def _student_row(st, metrics):
    d = StudentBriefSerializer(st).data
    d['parent_name'] = st.parent_name
    d['parent_phone'] = st.parent_phone
    d['metrics'] = metrics.get(st.id)
    return d


PERIODS = {'week': 7, 'month': 30, 'quarter': 91, 'year': 365}


def _since(request, default='month'):
    key = request.query_params.get('period') or default
    days = PERIODS.get(key)
    if days is None:
        try:
            days = max(1, min(int(request.query_params.get('days', 30)), 365))
        except ValueError:
            days = 30
        key = f'{days}d'
    return key, timezone.now() - timedelta(days=days)


@api_view(['GET'])
@permission_classes([IsTutor])
def tutor_overview(request):
    u = request.user
    students = list(tutee_qs(u).order_by('full_name')[:1000])
    ids = [s.id for s in students]
    week_ago = timezone.now() - timedelta(days=7)
    m = student_metrics(ids, since=timezone.now() - timedelta(days=30), tutor=u)

    at_risk = sorted([s for s in students if m[s.id]['risk']],
                     key=lambda s: -len(m[s.id]['risk_reasons']))
    rates = [m[i]['attendance']['rate'] for i in ids if m[i]['attendance']['rate'] is not None]
    scores = [m[i]['avg_score'] for i in ids if m[i]['avg_score'] is not None]

    notes = TutorNote.objects.filter(student_id__in=ids).select_related('student', 'tutor')
    if not is_admin(u):
        notes = notes.filter(tutor=u)
    follow_ups = notes.filter(status='open', follow_up__isnull=False).order_by('follow_up')[:6]

    inbox = Appeal.objects.filter(Q(recipient=u) | (Q(target='admin') if is_admin(u) else Q(pk__in=[])))

    absences = (Attendance.objects.filter(student_id__in=ids, date__gte=week_ago.date(),
                                          status__in=('absent', 'late'))
                .select_related('student', 'classroom').order_by('-date')[:8])

    return Response({
        'students_total': len(ids),
        'school_count': sum(1 for s in students if s.edu_level != 'university'),
        'university_count': sum(1 for s in students if s.edu_level == 'university'),
        'at_risk_count': len(at_risk),
        'avg_attendance': round(sum(rates) / len(rates), 1) if rates else None,
        'avg_score': round(sum(scores) / len(scores), 1) if scores else None,
        'absences_week': Attendance.objects.filter(student_id__in=ids, date__gte=week_ago.date(),
                                                   status='absent').count(),
        'open_notes': notes.filter(status='open').count(),
        'new_appeals': inbox.filter(status='new').count(),
        'at_risk': [_student_row(s, m) for s in at_risk[:8]],
        'follow_ups': TutorNoteSerializer(follow_ups, many=True).data,
        'recent_notes': TutorNoteSerializer(notes[:5], many=True).data,
        'recent_absences': AttendanceSerializer(absences, many=True).data,
    })


@api_view(['GET', 'POST'])
@permission_classes([IsTutor])
def tutor_students(request):
    u = request.user
    if request.method == 'POST':
        tutor = u
        if is_admin(u) and request.data.get('tutor_id'):
            tutor = get_object_or_404(User, pk=request.data['tutor_id'], role='tutor')
        st = None
        if request.data.get('student_id'):
            st = User.objects.filter(pk=request.data['student_id'], role='student').first()
        elif request.data.get('email'):
            st = User.objects.filter(email__iexact=request.data['email'].strip(), role='student').first()
        if not st:
            return Response({'detail': "O'quvchi topilmadi"}, status=404)
        _, created = TutorStudent.objects.get_or_create(tutor=tutor, student=st)
        if created:
            notify(st, 'system', f"Sizga tyutor biriktirildi: {tutor.display_name}", '/appeals')
        return Response(StudentBriefSerializer(st).data, status=201 if created else 200)

    qs = tutee_qs(u)
    p = request.query_params
    if p.get('edu_level') in ('school', 'university'):
        qs = qs.filter(edu_level=p['edu_level'])
    if p.get('q'):
        q = p['q']
        qs = qs.filter(Q(full_name__icontains=q) | Q(email__icontains=q) | Q(school__icontains=q)
                       | Q(study_group__icontains=q))
    students = list(qs.order_by('full_name')[:500])
    _, since = _since(request)
    m = student_metrics([s.id for s in students], since=since, tutor=u)
    rows = [_student_row(s, m) for s in students]
    if p.get('risk') == '1':
        rows = [r for r in rows if r['metrics']['risk']]
    return Response(rows)


@api_view(['GET', 'PATCH', 'DELETE'])
@permission_classes([IsTutor])
def tutor_student_detail(request, pk):
    u = request.user
    st = get_object_or_404(User, pk=pk, role='student')
    if pk not in tutee_ids(u):
        raise PermissionDenied("Bu o'quvchi sizga biriktirilmagan")

    if request.method == 'DELETE':
        TutorStudent.objects.filter(tutor=u, student=st).delete()
        return Response(status=204)

    if request.method == 'PATCH':
        # Tyutor ota-ona kontaktlari va guruh ma'lumotini yangilay oladi
        limits = {'parent_name': 120, 'parent_phone': 20, 'study_group': 40}
        changed = []
        for f, n in limits.items():
            if f in request.data:
                setattr(st, f, str(request.data.get(f) or '').strip()[:n])
                changed.append(f)
        if changed:
            st.save(update_fields=changed)

    m = student_metrics([st.id], tutor=u)
    month = student_metrics([st.id], since=timezone.now() - timedelta(days=30), tutor=u)
    classes = Classroom.objects.filter(memberships__student=st).select_related('teacher')
    notes = TutorNote.objects.filter(student=st).select_related('tutor')
    if not is_admin(u):
        notes = notes.filter(tutor=u)
    from apps.tests.models import TestAttempt
    attempts = (TestAttempt.objects.filter(student=st, finished_at__isnull=False)
                .select_related('test').order_by('-finished_at')[:15])
    from apps.courses.models import Enrollment
    enrollments = Enrollment.objects.filter(student=st).select_related('course')

    data = _student_row(st, m)
    data.update({
        'email': st.email, 'phone': st.phone, 'birth_year': st.birth_year, 'district': st.district,
        'metrics_month': month[st.id],
        'classes': [{'id': c.id, 'name': c.name, 'subject': c.subject, 'edu_level': c.edu_level,
                     'color': c.color, 'teacher': c.teacher.display_name if c.teacher else '',
                     'teacher_id': c.teacher_id} for c in classes],
        'attendance': AttendanceSerializer(
            Attendance.objects.filter(student=st).select_related('classroom', 'student')[:40], many=True).data,
        'submissions': SubmissionSerializer(
            Submission.objects.filter(student=st).select_related('assignment', 'student')
            .order_by('-submitted_at')[:30], many=True, context={'request': request}).data,
        'tests': [{'id': a.id, 'title': a.test.title, 'score_percent': round(a.score_percent, 1),
                   'passed': a.passed, 'finished_at': a.finished_at} for a in attempts],
        'courses': [{'id': e.id, 'title': e.course.title, 'progress': e.progress_percent,
                     'completed': e.completed} for e in enrollments],
        'notes': TutorNoteSerializer(notes, many=True).data,
        'appeals': AppealSerializer(Appeal.objects.filter(author=st).select_related('recipient')[:10],
                                    many=True).data,
    })
    return Response(data)


@api_view(['GET'])
@permission_classes([IsTutor])
def tutor_search_students(request):
    """O'quvchini biriktirish uchun qidiruv (email, ism, maktab)."""
    q = (request.query_params.get('q') or '').strip()
    if len(q) < 2:
        return Response([])
    qs = User.objects.filter(role='student').filter(
        Q(full_name__icontains=q) | Q(email__icontains=q) | Q(school__icontains=q))[:20]
    mine = tutee_ids(request.user)
    out = []
    for s in qs:
        d = StudentBriefSerializer(s).data
        d.pop('phone', None)  # biriktirilmagan o'quvchining telefoni ko'rsatilmaydi
        d['is_mine'] = s.id in mine
        out.append(d)
    return Response(out)


@api_view(['GET'])
@permission_classes([IsTutor])
def tutor_attendance(request):
    u = request.user
    key, since = _since(request)
    students = list(tutee_qs(u).order_by('full_name')[:500])
    ids = [s.id for s in students]
    m = student_metrics(ids, since=since, tutor=u)
    records = (Attendance.objects.filter(student_id__in=ids, date__gte=since.date(),
                                         status__in=('absent', 'late', 'excused'))
               .select_related('student', 'classroom').order_by('-date')[:100])
    return Response({
        'period': key,
        'rows': [_student_row(s, m) for s in students],
        'records': AttendanceSerializer(records, many=True).data,
    })


@api_view(['GET'])
@permission_classes([IsTutor])
def tutor_performance(request):
    u = request.user
    key, since = _since(request, default='quarter')
    students = list(tutee_qs(u).order_by('full_name')[:500])
    ids = [s.id for s in students]
    m = student_metrics(ids, since=since, tutor=u)
    from apps.tests.models import TestAttempt
    attempts = (TestAttempt.objects.filter(student_id__in=ids, finished_at__isnull=False,
                                           finished_at__gte=since)
                .select_related('test', 'student').order_by('-finished_at')[:40])
    graded = (Submission.objects.filter(student_id__in=ids, score__isnull=False, graded_at__gte=since)
              .select_related('assignment', 'assignment__classroom', 'student').order_by('-graded_at')[:40])
    return Response({
        'period': key,
        'rows': [_student_row(s, m) for s in students],
        'tests': [{'id': a.id, 'student': StudentBriefSerializer(a.student).data, 'title': a.test.title,
                   'score_percent': round(a.score_percent, 1), 'passed': a.passed,
                   'finished_at': a.finished_at} for a in attempts],
        'grades': [{'id': s.id, 'student': StudentBriefSerializer(s.student).data,
                    'title': s.assignment.title, 'classroom': s.assignment.classroom.name,
                    'score': s.score, 'max_score': s.assignment.max_score, 'percent': s.percent,
                    'graded_at': s.graded_at} for s in graded],
    })


@api_view(['GET'])
@permission_classes([IsTutor])
def tutor_reports(request):
    """Haftalik / oylik / choraklik hisobot."""
    u = request.user
    key, since = _since(request)
    students = list(tutee_qs(u).order_by('full_name')[:1000])
    ids = [s.id for s in students]
    m = student_metrics(ids, since=since, tutor=u)
    rows = [_student_row(s, m) for s in students]

    def avg(vals):
        vals = [v for v in vals if v is not None]
        return round(sum(vals) / len(vals), 1) if vals else None

    att_total = sum(r['metrics']['attendance']['total'] for r in rows)
    att_absent = sum(r['metrics']['attendance']['absent'] for r in rows)
    notes = TutorNote.objects.filter(student_id__in=ids, created_at__gte=since)
    if not is_admin(u):
        notes = notes.filter(tutor=u)
    by_kind = {k: notes.filter(kind=k).count() for k, _ in TutorNote.KIND_CHOICES}

    def group_summary(level):
        g = [r for r in rows if (r['edu_level'] or 'school') == level]
        return {
            'students': len(g),
            'avg_score': avg(r['metrics']['avg_score'] for r in g),
            'avg_attendance': avg(r['metrics']['attendance']['rate'] for r in g),
            'at_risk': sum(1 for r in g if r['metrics']['risk']),
        }

    return Response({
        'period': key,
        'since': since,
        'until': timezone.now(),
        'summary': {
            'students': len(rows),
            'avg_score': avg(r['metrics']['avg_score'] for r in rows),
            'tests_avg': avg(r['metrics']['tests_avg'] for r in rows),
            'avg_attendance': avg(r['metrics']['attendance']['rate'] for r in rows),
            'lessons_marked': att_total,
            'absences': att_absent,
            'missing': sum(r['metrics']['missing'] for r in rows),
            'at_risk': sum(1 for r in rows if r['metrics']['risk']),
            'notes': notes.count(),
            'notes_resolved': notes.filter(status='resolved').count(),
            'notes_by_kind': by_kind,
        },
        'by_level': {'school': group_summary('school'), 'university': group_summary('university')},
        'rows': rows,
    })


class TutorNoteViewSet(viewsets.ModelViewSet):
    """Individual ishlash: suhbatlar, muammolar, maslahatlar, ota-ona bilan aloqa."""
    serializer_class = TutorNoteSerializer
    permission_classes = [IsTutor]
    pagination_class = None
    filter_backends = []

    def get_queryset(self):
        u = self.request.user
        qs = TutorNote.objects.select_related('student', 'tutor')
        if not is_admin(u):
            qs = qs.filter(tutor=u)
        p = self.request.query_params
        if p.get('student'):
            qs = qs.filter(student_id=p['student'])
        if p.get('kind'):
            qs = qs.filter(kind=p['kind'])
        if p.get('status'):
            qs = qs.filter(status=p['status'])
        return qs[:300] if self.action == 'list' else qs

    def perform_create(self, serializer):
        u = self.request.user
        st = serializer.validated_data['student']
        if st.id not in tutee_ids(u):
            raise PermissionDenied("Bu o'quvchi sizga biriktirilmagan")
        serializer.save(tutor=u)

    def perform_update(self, serializer):
        serializer.save(student=serializer.instance.student)
