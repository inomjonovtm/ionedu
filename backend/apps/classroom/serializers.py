from rest_framework import serializers

from apps.accounts.serializers import UserMiniSerializer
from .models import (
    Classroom, ClassMembership, Assignment, Submission, Attendance,
    TutorNote, Appeal, Message,
)


ALLOWED_UPLOAD_EXT = {
    'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt', 'csv',
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'zip', 'rar', '7z', 'mp3', 'mp4', 'kml', 'kmz', 'geojson',
}
MAX_UPLOAD_MB = 25


def validate_upload(f):
    """Faqat xavfsiz fayl turlari (html/svg/js — yo'q) va hajm chegarasi."""
    if not f:
        return f
    ext = f.name.rsplit('.', 1)[-1].lower() if '.' in f.name else ''
    if ext not in ALLOWED_UPLOAD_EXT:
        raise serializers.ValidationError(
            f"Bu fayl turiga ruxsat yo'q (.{ext or '?'}). Ruxsat: PDF, Office, rasm, ZIP, MP4 va h.k.")
    if f.size > MAX_UPLOAD_MB * 1024 * 1024:
        raise serializers.ValidationError(f"Fayl hajmi {MAX_UPLOAD_MB} MB dan oshmasin")
    return f


class PublicUserSerializer(serializers.Serializer):
    """Email/telefonsiz — boshqa foydalanuvchilarga ko'rsatish uchun."""
    id = serializers.IntegerField()
    full_name = serializers.CharField()
    display_name = serializers.CharField()
    initials = serializers.CharField()
    avatar = serializers.ImageField()
    role = serializers.CharField()


class StudentBriefSerializer(UserMiniSerializer):
    """Mini user + ta'lim ma'lumotlari (o'qituvchi/tyutor uchun)."""

    class Meta(UserMiniSerializer.Meta):
        fields = UserMiniSerializer.Meta.fields + [
            'edu_level', 'grade', 'study_group', 'faculty', 'school', 'region',
        ]


class ClassroomSerializer(serializers.ModelSerializer):
    teacher = UserMiniSerializer(read_only=True)
    students_count = serializers.SerializerMethodField()
    assignments_count = serializers.SerializerMethodField()
    kind_label = serializers.CharField(read_only=True)
    my_role = serializers.SerializerMethodField()

    class Meta:
        model = Classroom
        fields = ['id', 'name', 'subject', 'description', 'edu_level', 'grade', 'institution',
                  'faculty', 'code', 'color', 'is_archived', 'created_at', 'teacher',
                  'students_count', 'assignments_count', 'kind_label', 'my_role']
        read_only_fields = ['id', 'code', 'created_at', 'teacher']

    def get_students_count(self, obj):
        v = getattr(obj, 'n_students', None)
        return v if v is not None else obj.memberships.count()

    def get_assignments_count(self, obj):
        v = getattr(obj, 'n_assignments', None)
        return v if v is not None else obj.assignments.count()

    def get_my_role(self, obj):
        req = self.context.get('request')
        u = getattr(req, 'user', None)
        if not u or not u.is_authenticated:
            return None
        if obj.teacher_id == u.id:
            return 'teacher'
        if u.role == 'admin':
            return 'admin'
        if u.role == 'tutor':
            return 'tutor'
        return 'student'

    def to_representation(self, obj):
        data = super().to_representation(obj)
        # Taklif kodini faqat sinf egasi / admin ko'radi
        if data.get('my_role') not in ('teacher', 'admin'):
            data.pop('code', None)
        return data


class SubmissionSerializer(serializers.ModelSerializer):
    student = StudentBriefSerializer(read_only=True)
    is_late = serializers.BooleanField(read_only=True)
    status = serializers.CharField(read_only=True)
    percent = serializers.FloatField(read_only=True)
    max_score = serializers.IntegerField(source='assignment.max_score', read_only=True)
    assignment_title = serializers.CharField(source='assignment.title', read_only=True)
    classroom_id = serializers.IntegerField(source='assignment.classroom_id', read_only=True)

    class Meta:
        model = Submission
        fields = ['id', 'assignment', 'assignment_title', 'classroom_id', 'student', 'text', 'file', 'link',
                  'submitted_at', 'updated_at',
                  'score', 'max_score', 'percent', 'feedback', 'graded_at', 'is_late', 'status']
        read_only_fields = ['id', 'assignment', 'student', 'submitted_at', 'updated_at',
                            'score', 'feedback', 'graded_at']


class AssignmentSerializer(serializers.ModelSerializer):
    created_by = UserMiniSerializer(read_only=True)
    classroom_name = serializers.CharField(source='classroom.name', read_only=True)
    classroom_color = serializers.CharField(source='classroom.color', read_only=True)
    submissions_count = serializers.SerializerMethodField()
    graded_count = serializers.SerializerMethodField()
    my_submission = serializers.SerializerMethodField()

    class Meta:
        model = Assignment
        fields = ['id', 'classroom', 'classroom_name', 'classroom_color', 'kind', 'title', 'description',
                  'attachment', 'link', 'due_at', 'max_score', 'created_at', 'updated_at', 'created_by',
                  'submissions_count', 'graded_count', 'my_submission']
        read_only_fields = ['id', 'created_at', 'updated_at', 'created_by']

    def get_submissions_count(self, obj):
        v = getattr(obj, 'n_submissions', None)
        return v if v is not None else obj.submissions.count()

    def get_graded_count(self, obj):
        v = getattr(obj, 'n_graded', None)
        return v if v is not None else obj.submissions.filter(score__isnull=False).count()

    def get_my_submission(self, obj):
        req = self.context.get('request')
        u = getattr(req, 'user', None)
        if not u or not u.is_authenticated or u.role != 'student':
            return None
        sub = next((s for s in obj.submissions.all() if s.student_id == u.id), None)
        return SubmissionSerializer(sub, context=self.context).data if sub else None

    def validate_attachment(self, f):
        return validate_upload(f)

    def validate_max_score(self, v):
        if v < 1 or v > 1000:
            raise serializers.ValidationError("Maksimal ball 1 dan 1000 gacha bo'lishi kerak")
        return v


class AttendanceSerializer(serializers.ModelSerializer):
    classroom_name = serializers.CharField(source='classroom.name', read_only=True)
    student = StudentBriefSerializer(read_only=True)

    class Meta:
        model = Attendance
        fields = ['id', 'classroom', 'classroom_name', 'student', 'date', 'status', 'note', 'created_at']


class TutorNoteSerializer(serializers.ModelSerializer):
    student_info = StudentBriefSerializer(source='student', read_only=True)
    tutor = UserMiniSerializer(read_only=True)

    class Meta:
        model = TutorNote
        fields = ['id', 'tutor', 'student', 'student_info', 'kind', 'title', 'text', 'status',
                  'follow_up', 'created_at', 'updated_at']
        read_only_fields = ['id', 'tutor', 'created_at', 'updated_at']


class AppealSerializer(serializers.ModelSerializer):
    author = StudentBriefSerializer(read_only=True)
    recipient = PublicUserSerializer(read_only=True)
    recipient_id = serializers.IntegerField(write_only=True, required=False, allow_null=True)
    responded_by = PublicUserSerializer(read_only=True)

    class Meta:
        model = Appeal
        fields = ['id', 'author', 'target', 'recipient', 'recipient_id', 'category', 'subject', 'text',
                  'status', 'response', 'responded_by', 'responded_at', 'created_at']
        read_only_fields = ['id', 'author', 'recipient', 'status', 'response', 'responded_by',
                            'responded_at', 'created_at']


class MessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = Message
        fields = ['id', 'sender', 'recipient', 'text', 'is_read', 'created_at']
        read_only_fields = fields


class MembershipSerializer(serializers.ModelSerializer):
    student = StudentBriefSerializer(read_only=True)

    class Meta:
        model = ClassMembership
        fields = ['id', 'student', 'joined_at']
