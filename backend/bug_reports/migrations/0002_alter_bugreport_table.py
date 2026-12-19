"""Rename the bug report table without losing existing reports."""

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("bug_reports", "0001_initial"),
    ]

    operations = [
        migrations.AlterModelTable(
            name="bugreport",
            table="bug_reports",
        ),
    ]
