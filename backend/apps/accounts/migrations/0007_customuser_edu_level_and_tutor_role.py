from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('accounts', '0006_passwordresetcode_email_alter_customuser_email_and_more'),
    ]

    operations = [
        migrations.AlterField(
            model_name='customuser',
            name='role',
            field=models.CharField(
                choices=[('student', 'Student'), ('teacher', 'Teacher'), ('tutor', 'Tutor'), ('admin', 'Admin')],
                default='student', max_length=10),
        ),
        migrations.AlterField(
            model_name='customuser',
            name='school',
            field=models.CharField(blank=True, default='', help_text="Maktab yoki oliy ta'lim muassasasi nomi", max_length=200),
        ),
        migrations.AddField(
            model_name='customuser',
            name='edu_level',
            field=models.CharField(blank=True, choices=[('school', 'Maktab'), ('university', 'Universitet')], default='school', max_length=12),
        ),
        migrations.AddField(
            model_name='customuser',
            name='grade',
            field=models.PositiveSmallIntegerField(blank=True, help_text='Maktabda sinf (1–11), universitetda kurs (1–6)', null=True),
        ),
        migrations.AddField(
            model_name='customuser',
            name='study_group',
            field=models.CharField(blank=True, default='', help_text='Masalan: 9-A sinf yoki 211-guruh', max_length=40),
        ),
        migrations.AddField(
            model_name='customuser',
            name='faculty',
            field=models.CharField(blank=True, default='', help_text="Universitet fakulteti / yo'nalishi", max_length=160),
        ),
        migrations.AddField(
            model_name='customuser',
            name='parent_name',
            field=models.CharField(blank=True, default='', max_length=120),
        ),
        migrations.AddField(
            model_name='customuser',
            name='parent_phone',
            field=models.CharField(blank=True, default='', max_length=20),
        ),
    ]
