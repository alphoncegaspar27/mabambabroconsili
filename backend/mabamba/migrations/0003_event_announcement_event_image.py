from django.core.validators import FileExtensionValidator
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("mabamba", "0002_alter_examresult_document_alter_heroslide_image"),
    ]

    operations = [
        migrations.AddField(
            model_name="event",
            name="announcement",
            field=models.TextField(blank=True),
        ),
        migrations.AddField(
            model_name="event",
            name="image",
            field=models.ImageField(
                blank=True,
                upload_to="events/",
                validators=[
                    FileExtensionValidator(
                        allowed_extensions=["jpg", "jpeg", "png", "webp"]
                    )
                ],
            ),
        ),
    ]
