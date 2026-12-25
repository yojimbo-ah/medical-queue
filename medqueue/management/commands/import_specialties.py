import csv
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from medqueue.models import Specialty


class Command(BaseCommand):
    help = 'Validate and import a CSV containing specialty names and average durations.'

    required_headers = ('name', 'average_duration_minutes')

    def add_arguments(self, parser):
        parser.add_argument('csv_file', type=Path)

    def handle(self, *args, **options):
        csv_file = options['csv_file']
        try:
            specialties = self._read_and_validate(csv_file)
        except OSError as exc:
            raise CommandError(f'Could not read {csv_file}: {exc}') from exc

        with transaction.atomic():
            for name, duration in specialties:
                Specialty.objects.update_or_create(
                    name=name, defaults={'average_duration_minutes': duration}
                )

        self.stdout.write(
            self.style.SUCCESS(f'Imported or updated {len(specialties)} specialties.')
        )

    def _read_and_validate(self, csv_file):
        errors = []
        specialties = []
        seen_names = set()
        with csv_file.open(encoding='utf-8-sig', newline='') as source:
            reader = csv.DictReader(source, skipinitialspace=True)
            if reader.fieldnames is None:
                raise CommandError(
                    'CSV is empty; expected name,average_duration_minutes headers.'
                )

            headers = [header.strip() for header in reader.fieldnames]
            if len(headers) != len(set(headers)) or set(headers) != set(
                self.required_headers
            ):
                expected = ','.join(self.required_headers)
                raise CommandError(f'CSV headers must be exactly: {expected}.')
            reader.fieldnames = headers

            for row in reader:
                row_number = reader.line_num
                if None not in row and all(
                    not (value or '').strip() for value in row.values()
                ):
                    continue

                row_errors = []
                if None in row:
                    row_errors.append('too many columns')
                if any(row.get(header) is None for header in self.required_headers):
                    row_errors.append('missing column value')

                name = (row.get('name') or '').strip()
                if not name:
                    row_errors.append('name is required')
                elif len(name) > 120:
                    row_errors.append('name must be 120 characters or fewer')
                elif name.casefold() in seen_names:
                    row_errors.append(f'duplicate specialty name {name!r}')

                raw_duration = (row.get('average_duration_minutes') or '').strip()
                try:
                    duration = int(raw_duration)
                    if not 1 <= duration <= 32767:
                        row_errors.append(
                            'average_duration_minutes must be between 1 and 32767'
                        )
                except ValueError:
                    row_errors.append('average_duration_minutes must be a whole number')

                if row_errors:
                    errors.append(f'Row {row_number}: {"; ".join(row_errors)}.')
                else:
                    seen_names.add(name.casefold())
                    specialties.append((name, duration))

        if not specialties and not errors:
            errors.append('CSV contains no specialty rows.')
        if errors:
            raise CommandError('CSV validation failed:\n- ' + '\n- '.join(errors))
        return specialties
