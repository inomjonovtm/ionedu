from django.db import migrations


def forwards(apps, schema_editor):
    """Email-code confirmation was removed: nobody is left waiting on a code."""
    User = apps.get_model('accounts', 'CustomUser')
    User.objects.filter(is_verified=False).update(is_verified=True)


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0009_customuser_edu_level_and_tutor_role'),
    ]

    operations = [
        migrations.RunPython(forwards, migrations.RunPython.noop),
    ]
