from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("mabamba", "0003_event_announcement_event_image"),
    ]

    operations = [
        migrations.AddField(
            model_name="event",
            name="summary",
            field=models.CharField(
                blank=True,
                help_text="A brief introduction shown beside the event photo.",
                max_length=500,
                verbose_name="Short summary",
            ),
        ),
    ]
