"""Classroom: o'qituvchi sinf (maktab) yoki guruh (universitet) yaratadi,
o'quvchilar kod orqali qo'shiladi, o'qituvchi topshiriq beradi va baholaydi."""
from datetime import date as date_cls

from django.contrib.auth import get_user_model
from django.db.models import Count, Q, Prefetch
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response

from apps.notifications.utils import notify
from .access import (
    tutee_ids, is_admin, can_manage_class, can_view_class, is_member, visible_classroom_ids,
)
from .models import Classroom, ClassMembership, Assignment, Submission, Attendance
from .serializers import (
    ClassroomSerializer, AssignmentSerializer, SubmissionSerializer, StudentBriefSerializer,
    validate_upload,
)

User = get_user_model()


def _parse_date(value):
    if not value:
        return timezone.localdate()
    try:
        return date_cls.fromisoformat(str(value)[:10])
    except ValueError:
        raise ValidationError({'date': "Sana formati YYYY-MM-DD bo'lishi kerak"})


def _scoped_memberships(u, classroom):
    """Sinf a'zolari. Tyutor faqat o'ziga biriktirilgan o'quvchilarni ko'radi."""
    ms = classroom.memberships.select_related('student')
    if u.role == 'tutor':
        ms = ms.filter(student_id__in=tutee_ids(u))
    return ms


class ClassroomViewSet(viewsets.ModelViewSet):
    serializer_class = ClassroomSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None
    filter_backends = []

    def get_queryset(self):
        u = self.request.user
        qs = Classroom.objects.filter(id__in=visible_classroom_ids(u)).select_related('teacher')
        p = self.request.query_params
        archived = p.get('archived')
        if self.action == 'list':
            # Arxiv filtri faqat ro'yxatga — arxivdagi sinf sahifasi ochilaveradi
            if archived == '1':
                qs = qs.filter(is_archived=True)
            elif archived != 'all':
                qs = qs.filter(is_archived=False)
        if p.get('edu_level') in ('school', 'university'):
            qs = qs.filter(edu_level=p['edu_level'])
        if p.get('mine') == '1':
            qs = qs.filter(teacher=u)
        return qs.annotate(
            n_students=Count('memberships', distinct=True),
            n_assignments=Count('assignments', distinct=True),
        ).order_by('-created_at')

    def perform_create(self, serializer):
        u = self.request.user
        if u.role not in ('teacher', 'admin') and not u.is_superuser:
            raise PermissionDenied("Sinf/guruhni faqat o'qituvchi yarata oladi")
        serializer.save(teacher=u)

    def perform_update(self, serializer):
        if not can_manage_class(self.request.user, serializer.instance):
            raise PermissionDenied()
        serializer.save()

    def perform_destroy(self, instance):
        if not can_manage_class(self.request.user, instance):
            raise PermissionDenied()
        instance.delete()

    def _managed(self, pk):
        c = get_object_or_404(Classroom, pk=pk)
        if not can_manage_class(self.request.user, c):
            raise PermissionDenied("Bu sinf sizga tegishli emas")
        return c

    # ---------- a'zolik ----------

    @action(detail=False, methods=['post'])
    def join(self, request):
        code = (request.data.get('code') or '').strip().upper()
        if not code:
            raise ValidationError({'code': 'Kodni kiriting'})
        c = Classroom.objects.filter(code=code, is_archived=False).first()
        if not c:
            return Response({'detail': "Bunday kodli sinf/guruh topilmadi"}, status=404)
        if request.user.role != 'student':
            return Response({'detail': "Faqat o'quvchilar kod orqali qo'shila oladi"}, status=403)
        _, created = ClassMembership.objects.get_or_create(classroom=c, student=request.user)
        if created:
            notify(c.teacher, 'system',
                   f"{request.user.display_name} «{c.name}» {c.kind_label.lower()}iga qo'shildi",
                   f'/classes/{c.id}')
        return Response(ClassroomSerializer(c, context={'request': request}).data,
                        status=201 if created else 200)

    @action(detail=True, methods=['post'])
    def leave(self, request, pk=None):
        ClassMembership.objects.filter(classroom_id=pk, student=request.user).delete()
        return Response(status=204)

    @action(detail=True, methods=['get'])
    def members(self, request, pk=None):
        c = get_object_or_404(Classroom, pk=pk)
        u = request.user
        if not can_view_class(u, c):
            raise PermissionDenied()
        ms = _scoped_memberships(u, c)
        if can_manage_class(u, c) or u.role == 'tutor':
            data = [{'id': m.id, 'joined_at': m.joined_at,
                     'student': StudentBriefSerializer(m.student).data} for m in ms]
        else:
            # Sinfdoshlar bir-birining email/telefonini ko'rmaydi
            data = [{'id': m.id, 'joined_at': m.joined_at, 'student': {
                'id': m.student.id, 'display_name': m.student.display_name,
                'initials': m.student.initials,
                'edu_level': m.student.edu_level,
                'avatar': m.student.avatar.url if m.student.avatar else None,
            }} for m in ms]
        return Response({
            'teacher': StudentBriefSerializer(c.teacher).data if c.teacher else None,
            'members': data,
        })

    @action(detail=True, methods=['post'])
    def add_student(self, request, pk=None):
        c = self._managed(pk)
        email = (request.data.get('email') or '').strip().lower()
        student = User.objects.filter(email__iexact=email, role='student').first() if email else None
        if not student:
            return Response({'detail': "Bu email bilan o'quvchi topilmadi"}, status=404)
        _, created = ClassMembership.objects.get_or_create(classroom=c, student=student)
        if created:
            notify(student, 'system', f"Siz «{c.name}» {c.kind_label.lower()}iga qo'shildingiz",
                   f'/classes/{c.id}')
        return Response(StudentBriefSerializer(student).data, status=201 if created else 200)

    @action(detail=True, methods=['post'])
    def remove_student(self, request, pk=None):
        c = self._managed(pk)
        ClassMembership.objects.filter(classroom=c, student_id=request.data.get('student_id')).delete()
        return Response(status=204)

    @action(detail=True, methods=['post'])
    def regenerate_code(self, request, pk=None):
        c = self._managed(pk)
        c.code = ''
        c.save()
        return Response({'code': c.code})

    # ---------- baholar jurnali ----------

    @action(detail=True, methods=['get'])
    def gradebook(self, request, pk=None):
        c = get_object_or_404(Classroom, pk=pk)
        u = request.user
        if not (can_manage_class(u, c) or (u.role == 'tutor' and can_view_class(u, c))):
            raise PermissionDenied()
        assignments = list(c.assignments.filter(kind='assignment').order_by('created_at'))
        mems = list(_scoped_memberships(u, c))
        subs = Submission.objects.filter(assignment__in=assignments).select_related('assignment')
        cell = {(s.student_id, s.assignment_id): s for s in subs}
        now = timezone.now()
        rows = []
        for m in mems:
            st = m.student
            cells, percents = [], []
            for a in assignments:
                s = cell.get((st.id, a.id))
                if s:
                    cells.append({'submission_id': s.id, 'score': s.score, 'status': s.status,
                                  'is_late': s.is_late})
                    if s.percent is not None:
                        percents.append(s.percent)
                else:
                    missing = bool(a.due_at and m.joined_at <= a.due_at < now)
                    cells.append({'submission_id': None, 'score': None,
                                  'status': 'missing' if missing else 'none', 'is_late': False})
            rows.append({
                'student': StudentBriefSerializer(st).data,
                'cells': cells,
                'average': round(sum(percents) / len(percents), 1) if percents else None,
            })
        return Response({
            'assignments': [{'id': a.id, 'title': a.title, 'max_score': a.max_score,
                             'due_at': a.due_at} for a in assignments],
            'rows': rows,
        })

    # ---------- davomat ----------

    @action(detail=True, methods=['get', 'post'])
    def attendance(self, request, pk=None):
        c = get_object_or_404(Classroom, pk=pk)
        u = request.user
        if request.method == 'POST':
            if not can_manage_class(u, c):
                raise PermissionDenied()
            day = _parse_date(request.data.get('date'))
            member_ids = set(c.memberships.values_list('student_id', flat=True))
            valid = dict(Attendance.STATUS_CHOICES)
            saved = 0
            for rec in request.data.get('records') or []:
                sid = rec.get('student')
                st = rec.get('status')
                if sid not in member_ids or st not in valid:
                    continue
                Attendance.objects.update_or_create(
                    classroom=c, student_id=sid, date=day,
                    defaults={'status': st, 'note': (rec.get('note') or '')[:200], 'marked_by': u},
                )
                saved += 1
            return Response({'saved': saved, 'date': day})

        if not (can_manage_class(u, c) or (u.role == 'tutor' and can_view_class(u, c))):
            raise PermissionDenied()
        day = _parse_date(request.query_params.get('date'))
        day_recs = {a.student_id: a for a in c.attendance.filter(date=day)}
        summary = {}
        for row in (c.attendance.values('student_id')
                    .annotate(present=Count('id', filter=Q(status='present')),
                              absent=Count('id', filter=Q(status='absent')),
                              late=Count('id', filter=Q(status='late')),
                              excused=Count('id', filter=Q(status='excused')))):
            summary[row['student_id']] = row
        members = []
        for m in _scoped_memberships(u, c):
            rec = day_recs.get(m.student_id)
            members.append({
                'student': StudentBriefSerializer(m.student).data,
                'status': rec.status if rec else None,
                'note': rec.note if rec else '',
                'summary': summary.get(m.student_id, {'present': 0, 'absent': 0, 'late': 0, 'excused': 0}),
            })
        dates = list(c.attendance.order_by('-date').values_list('date', flat=True).distinct()[:30])
        return Response({'date': day, 'members': members, 'marked_dates': dates})


class AssignmentViewSet(viewsets.ModelViewSet):
    serializer_class = AssignmentSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    pagination_class = None
    filter_backends = []

    def get_queryset(self):
        u = self.request.user
        qs = (Assignment.objects
              .filter(classroom_id__in=visible_classroom_ids(u))
              .select_related('classroom', 'created_by')
              .annotate(n_submissions=Count('submissions', distinct=True),
                        n_graded=Count('submissions', filter=Q(submissions__score__isnull=False), distinct=True)))
        if u.role == 'student':
            qs = qs.prefetch_related(Prefetch('submissions', queryset=Submission.objects.filter(student=u)))
        p = self.request.query_params
        if p.get('classroom'):
            qs = qs.filter(classroom_id=p['classroom'])
        if p.get('kind'):
            qs = qs.filter(kind=p['kind'])
        return qs.order_by('-created_at')

    def perform_create(self, serializer):
        u = self.request.user
        c = serializer.validated_data['classroom']
        if not can_manage_class(u, c):
            raise PermissionDenied("Faqat sinf o'qituvchisi topshiriq bera oladi")
        a = serializer.save(created_by=u)
        label = dict(Assignment.KIND_CHOICES).get(a.kind, 'Topshiriq')
        for m in c.memberships.select_related('student'):
            notify(m.student, 'system', f"«{c.name}»: yangi {label.lower()} — {a.title}",
                   f'/classes/{c.id}/a/{a.id}')

    def perform_update(self, serializer):
        inst = serializer.instance
        if not can_manage_class(self.request.user, inst.classroom):
            raise PermissionDenied()
        serializer.save(classroom=inst.classroom)

    def perform_destroy(self, instance):
        if not can_manage_class(self.request.user, instance.classroom):
            raise PermissionDenied()
        instance.delete()

    @action(detail=True, methods=['get'])
    def submissions(self, request, pk=None):
        a = self.get_object()
        u = request.user
        if not (can_manage_class(u, a.classroom) or u.role == 'tutor'):
            raise PermissionDenied()
        subs = {s.student_id: s for s in a.submissions.select_related('student', 'assignment')}
        rows = []
        for m in _scoped_memberships(u, a.classroom):
            s = subs.get(m.student_id)
            rows.append({
                'student': StudentBriefSerializer(m.student).data,
                'submission': SubmissionSerializer(s, context={'request': request}).data if s else None,
            })
        return Response(rows)

    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        a = self.get_object()
        u = request.user
        if a.kind != 'assignment':
            return Response({'detail': "Bu topshiriq emas — javob yuborilmaydi"}, status=400)
        if not is_member(u, a.classroom):
            raise PermissionDenied("Siz bu sinf a'zosi emassiz")
        text = (request.data.get('text') or '').strip()
        link = (request.data.get('link') or '').strip()
        file = request.FILES.get('file')
        if file:
            try:
                validate_upload(file)
            except ValidationError as e:
                return Response({'detail': e.detail[0] if isinstance(e.detail, list) else str(e.detail)}, status=400)
        sub = Submission.objects.filter(assignment=a, student=u).first()
        if sub and sub.score is not None:
            return Response({'detail': "Ish baholangan — endi o'zgartirib bo'lmaydi"}, status=400)
        if not (text or link or file or (sub and sub.file)):
            return Response({'detail': "Javob matni, fayl yoki havola kiriting"}, status=400)
        if link and not link.startswith(('http://', 'https://')):
            return Response({'detail': "Havola http:// yoki https:// bilan boshlanishi kerak"}, status=400)
        sub = sub or Submission(assignment=a, student=u)
        sub.text, sub.link = text, link
        if file:
            sub.file = file
        sub.submitted_at = timezone.now()
        sub.save()
        notify(a.classroom.teacher, 'system', f"{u.display_name} «{a.title}» topshirig'ini yubordi",
               f'/classes/{a.classroom_id}/a/{a.id}')
        return Response(SubmissionSerializer(sub, context={'request': request}).data, status=201)

    @action(detail=True, methods=['post'])
    def unsubmit(self, request, pk=None):
        a = self.get_object()
        sub = Submission.objects.filter(assignment=a, student=request.user).first()
        if not sub:
            return Response(status=204)
        if sub.score is not None:
            return Response({'detail': "Baholangan ishni qaytarib olib bo'lmaydi"}, status=400)
        sub.delete()
        return Response(status=204)

    @action(detail=True, methods=['post'])
    def grade(self, request, pk=None):
        """O'qituvchi baholaydi: {student, score, feedback}. Ish topshirilmagan bo'lsa ham
        (masalan, og'zaki javob) baho qo'yish mumkin."""
        a = self.get_object()
        u = request.user
        if not can_manage_class(u, a.classroom):
            raise PermissionDenied()
        sid = request.data.get('student')
        if not ClassMembership.objects.filter(classroom=a.classroom, student_id=sid).exists():
            return Response({'detail': "O'quvchi bu sinfda emas"}, status=400)
        raw = request.data.get('score')
        if raw in (None, ''):
            score = None
        else:
            try:
                score = int(raw)
            except (TypeError, ValueError):
                return Response({'detail': "Ball butun son bo'lishi kerak"}, status=400)
            if score < 0 or score > a.max_score:
                return Response({'detail': f"Ball 0 dan {a.max_score} gacha bo'lishi kerak"}, status=400)
        sub = Submission.objects.filter(assignment=a, student_id=sid).first()
        has_work = bool(sub and (sub.text or sub.file or sub.link))
        if score is None and not has_work:
            # Bo'sh (ish topshirilmagan) yozuvdan bahoni olib tashlash = yozuvni o'chirish
            if sub:
                sub.delete()
            return Response({'detail': 'Baho olib tashlandi'}, status=200)
        sub = sub or Submission(assignment=a, student_id=sid)
        sub.score = score
        sub.feedback = request.data.get('feedback', sub.feedback) or ''
        sub.graded_at = timezone.now() if score is not None else None
        sub.graded_by = u if score is not None else None
        sub.save()
        if score is not None:
            notify(sub.student, 'system', f"«{a.title}» baholandi: {score}/{a.max_score}",
                   f'/classes/{a.classroom_id}/a/{a.id}')
        return Response(SubmissionSerializer(sub, context={'request': request}).data)
