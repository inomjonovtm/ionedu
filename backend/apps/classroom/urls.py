from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import ClassroomViewSet, AssignmentViewSet
from .tutor_views import (
    TutorNoteViewSet, tutor_overview, tutor_students, tutor_student_detail,
    tutor_search_students, tutor_attendance, tutor_performance, tutor_reports,
)
from .comm_views import (
    AppealViewSet, message_threads, message_contacts, message_conversation, message_unread,
)

router = DefaultRouter()
router.register(r'classrooms', ClassroomViewSet, basename='classroom')
router.register(r'assignments', AssignmentViewSet, basename='assignment')
router.register(r'tutor/notes', TutorNoteViewSet, basename='tutor-note')
router.register(r'appeals', AppealViewSet, basename='appeal')

urlpatterns = [
    path('tutor/overview/', tutor_overview),
    path('tutor/students/', tutor_students),
    path('tutor/students/<int:pk>/', tutor_student_detail),
    path('tutor/search-students/', tutor_search_students),
    path('tutor/attendance/', tutor_attendance),
    path('tutor/performance/', tutor_performance),
    path('tutor/reports/', tutor_reports),
    path('messages/threads/', message_threads),
    path('messages/contacts/', message_contacts),
    path('messages/unread/', message_unread),
    path('messages/with/<int:user_id>/', message_conversation),
    path('', include(router.urls)),
]
