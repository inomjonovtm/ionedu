from django.contrib import admin

from .models import (
    Classroom, ClassMembership, Assignment, Submission, Attendance,
    TutorStudent, TutorNote, Appeal, Message,
)


class MembershipInline(admin.TabularInline):
    model = ClassMembership
    extra = 0
    raw_id_fields = ('student',)


@admin.register(Classroom)
class ClassroomAdmin(admin.ModelAdmin):
    list_display = ('name', 'subject', 'edu_level', 'teacher', 'code', 'is_archived', 'created_at')
    list_filter = ('edu_level', 'is_archived')
    search_fields = ('name', 'subject', 'code', 'institution')
    raw_id_fields = ('teacher',)
    inlines = [MembershipInline]


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = ('title', 'classroom', 'kind', 'due_at', 'max_score', 'created_at')
    list_filter = ('kind',)
    search_fields = ('title',)


@admin.register(Submission)
class SubmissionAdmin(admin.ModelAdmin):
    list_display = ('assignment', 'student', 'score', 'submitted_at', 'graded_at')
    raw_id_fields = ('student', 'assignment', 'graded_by')


@admin.register(Attendance)
class AttendanceAdmin(admin.ModelAdmin):
    list_display = ('classroom', 'student', 'date', 'status')
    list_filter = ('status', 'date')
    raw_id_fields = ('student', 'marked_by')


@admin.register(TutorStudent)
class TutorStudentAdmin(admin.ModelAdmin):
    list_display = ('tutor', 'student', 'assigned_at')
    raw_id_fields = ('tutor', 'student')


@admin.register(TutorNote)
class TutorNoteAdmin(admin.ModelAdmin):
    list_display = ('title', 'tutor', 'student', 'kind', 'status', 'created_at')
    list_filter = ('kind', 'status')
    raw_id_fields = ('tutor', 'student')


@admin.register(Appeal)
class AppealAdmin(admin.ModelAdmin):
    list_display = ('subject', 'author', 'target', 'recipient', 'category', 'status', 'created_at')
    list_filter = ('target', 'category', 'status')
    raw_id_fields = ('author', 'recipient', 'responded_by')


@admin.register(Message)
class MessageAdmin(admin.ModelAdmin):
    list_display = ('sender', 'recipient', 'created_at', 'is_read')
    raw_id_fields = ('sender', 'recipient')
