"""Muloqot: murojaatlar (muammo/taklif/savol) va ichki xabarlar."""
from django.contrib.auth import get_user_model
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import mixins, permissions, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from apps.notifications.utils import notify
from .access import is_admin, is_staff_role, contact_ids
from .models import Appeal, Message, TutorStudent
from .serializers import AppealSerializer, MessageSerializer, PublicUserSerializer as UserMiniSerializer

User = get_user_model()


# ───────────────────────── Murojaatlar ─────────────────────────

class AppealViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin,
                    viewsets.GenericViewSet):
    serializer_class = AppealSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None
    filter_backends = []

    def _inbox_q(self, u):
        q = Q(recipient=u)
        if is_admin(u):
            q |= Q(target='admin')
        return q

    def get_queryset(self):
        u = self.request.user
        qs = Appeal.objects.select_related('author', 'recipient', 'responded_by')
        if self.action == 'list':
            box = self.request.query_params.get('box', 'sent')
            qs = qs.filter(self._inbox_q(u)) if box == 'inbox' else qs.filter(author=u)
            st = self.request.query_params.get('status')
            if st:
                qs = qs.filter(status=st)
            return qs[:300]
        return qs.filter(Q(author=u) | self._inbox_q(u))

    def perform_create(self, serializer):
        u = self.request.user
        target = serializer.validated_data.get('target', 'tutor')
        rid = serializer.validated_data.pop('recipient_id', None)
        recipient = None
        if target == 'tutor':
            links = TutorStudent.objects.filter(student=u).select_related('tutor')
            if rid:
                links = links.filter(tutor_id=rid)
            link = links.first()
            if not link:
                raise ValidationError({'detail': "Sizga tyutor biriktirilmagan. Ma'muriyatga murojaat qiling."})
            recipient = link.tutor
        elif target == 'teacher':
            # Faqat o'quvchining o'z sinf/guruh o'qituvchisi
            recipient = (User.objects.filter(pk=rid, taught_classrooms__memberships__student=u).first()
                         if rid else None)
            if not recipient:
                raise ValidationError({'detail': "O'qituvchini tanlang"})
        appeal = serializer.save(author=u, recipient=recipient)
        msg = f"Yangi murojaat: {appeal.subject} — {u.display_name}"
        if recipient:
            notify(recipient, 'system', msg, '/appeals?box=inbox')
        else:
            for admin in User.objects.filter(role='admin')[:20]:
                notify(admin, 'system', msg, '/appeals?box=inbox')

    @action(detail=True, methods=['post'])
    def respond(self, request, pk=None):
        appeal = self.get_object()
        u = request.user
        if not (appeal.recipient_id == u.id or is_admin(u)):
            raise PermissionDenied()
        st = request.data.get('status') or 'resolved'
        if st not in dict(Appeal.STATUS_CHOICES):
            raise ValidationError({'status': "Noto'g'ri holat"})
        text = (request.data.get('response') or '').strip()
        appeal.status = st
        if text:
            appeal.response = text
            appeal.responded_by = u
            appeal.responded_at = timezone.now()
        appeal.save()
        notify(appeal.author, 'system',
               f"Murojaatingizga javob: {appeal.subject} — {dict(Appeal.STATUS_CHOICES)[st]}",
               '/appeals')
        return Response(AppealSerializer(appeal).data)

    @action(detail=False, methods=['get'])
    def recipients(self, request):
        """Murojaat qilish mumkin bo'lgan tyutor va o'qituvchilar."""
        u = request.user
        tutors = User.objects.filter(tutees__student=u).distinct()
        teachers = User.objects.filter(taught_classrooms__memberships__student=u).distinct()
        if is_staff_role(u):
            teachers = User.objects.none()
        return Response({
            'tutors': UserMiniSerializer(tutors, many=True).data,
            'teachers': UserMiniSerializer(teachers, many=True).data,
        })


# ───────────────────────── Xabarlar ─────────────────────────

def _can_message(u, other):
    """Faqat kontaktlarga (sinf/guruh, tyutor bog'lanishi) yoki o'ziga yozgan odamga.
    Administrator hammaga yoza oladi."""
    if other.id == u.id or not other.is_active:
        return False
    if is_admin(u):
        return True
    if other.id in contact_ids(u):
        return True
    return Message.objects.filter(sender=other, recipient=u).exists()


def _has_thread(u, other):
    return Message.objects.filter(Q(sender=u, recipient=other) | Q(sender=other, recipient=u)).exists()


@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def message_threads(request):
    u = request.user
    msgs = (Message.objects.filter(Q(sender=u) | Q(recipient=u))
            .select_related('sender', 'recipient').order_by('-created_at')[:1000])
    threads = {}
    for m in msgs:
        other = m.recipient if m.sender_id == u.id else m.sender
        t = threads.get(other.id)
        if not t:
            t = threads[other.id] = {
                'user': UserMiniSerializer(other).data,
                'last': MessageSerializer(m).data,
                'unread': 0,
            }
        if m.recipient_id == u.id and not m.is_read:
            t['unread'] += 1
    return Response(list(threads.values()))


@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def message_contacts(request):
    u = request.user
    q = (request.query_params.get('q') or '').strip()
    if q and is_admin(u):
        qs = User.objects.filter(is_active=True).exclude(pk=u.pk).filter(
            Q(full_name__icontains=q) | Q(email__icontains=q))[:20]
    else:
        qs = User.objects.filter(pk__in=list(contact_ids(u))[:300], is_active=True)
        if q:
            qs = qs.filter(Q(full_name__icontains=q) | Q(email__icontains=q))
        qs = qs.order_by('role', 'full_name')[:100]
    return Response(UserMiniSerializer(qs, many=True).data)


@api_view(['GET', 'POST'])
@permission_classes([permissions.IsAuthenticated])
def message_conversation(request, user_id):
    u = request.user
    other = get_object_or_404(User, pk=user_id)
    if request.method == 'POST':
        text = (request.data.get('text') or '').strip()
        if not text:
            raise ValidationError({'text': "Xabar bo'sh"})
        if len(text) > 4000:
            raise ValidationError({'text': 'Xabar juda uzun'})
        if not _can_message(u, other):
            raise PermissionDenied("Bu foydalanuvchiga yozish mumkin emas")
        m = Message.objects.create(sender=u, recipient=other, text=text)
        return Response(MessageSerializer(m).data, status=201)

    can_write = _can_message(u, other)
    if not can_write and not _has_thread(u, other):
        # Begona foydalanuvchining profilini id bo'yicha "tekshirib chiqish" mumkin emas
        return Response({'detail': 'Topilmadi'}, status=404)
    qs = Message.objects.filter(Q(sender=u, recipient=other) | Q(sender=other, recipient=u))
    qs.filter(recipient=u, is_read=False).update(is_read=True)
    msgs = list(qs.order_by('-created_at')[:200])[::-1]
    return Response({
        'user': UserMiniSerializer(other).data,
        'can_write': can_write,
        'messages': MessageSerializer(msgs, many=True).data,
    })


@api_view(['GET'])
@permission_classes([permissions.IsAuthenticated])
def message_unread(request):
    u = request.user
    inbox_appeals = Appeal.objects.filter(Q(recipient=u) | (Q(target='admin') if is_admin(u) else Q(pk__in=[])),
                                          status='new').count()
    return Response({
        'messages': Message.objects.filter(recipient=u, is_read=False).count(),
        'appeals': inbox_appeals,
    })
