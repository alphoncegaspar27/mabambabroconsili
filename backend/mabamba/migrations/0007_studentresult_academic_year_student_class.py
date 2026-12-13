import re

import mabamba.models
from django.db import migrations, models
from django.db.models.functions import Lower


def populate_result_year_and_class(apps, schema_editor):
    StudentResult = apps.get_model("mabamba", "StudentResult")
    for result in StudentResult.objects.select_related("student").iterator():
        match = re.search(r"\b(20\d{2})\b", result.term)
        year = int(match.group(1)) if match else result.created_at.year
        StudentResult.objects.filter(pk=result.pk).update(
            academic_year=year,
            student_class=result.student.student_class or "",
        )


class Migration(migrations.Migration):

    dependencies = [
        ("mabamba", "0006_student_district_student_father_name_and_more"),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name="studentresult",
            name="unique_student_subject_term",
        ),
        migrations.AddField(
            model_name="studentresult",
            name="academic_year",
            field=models.PositiveSmallIntegerField(null=True),
        ),
        migrations.AddField(
            model_name="studentresult",
            name="student_class",
            field=models.CharField(blank=True, max_length=50),
        ),
        migrations.RunPython(
            populate_result_year_and_class,
            migrations.RunPython.noop,
        ),
        migrations.AlterField(
            model_name="studentresult",
            name="academic_year",
            field=models.PositiveSmallIntegerField(
                default=mabamba.models.current_academic_year
            ),
        ),
        migrations.AddConstraint(
            model_name="studentresult",
            constraint=models.UniqueConstraint(
                "student",
                Lower("subject"),
                Lower("term"),
                "academic_year",
                name="unique_student_subject_term",
            ),
        ),
    ]
