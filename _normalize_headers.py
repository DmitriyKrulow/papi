# -*- coding: utf-8 -*-
"""Нормализация <h1> страниц: единый размер (text-2xl sm:text-3xl) и цвет текста."""
import io
import os
import re

ROOT = os.path.join('frontend', 'src')

size_re = re.compile(r'(<h1\s+className=")text-(?:2xl|3xl)(?:\s+(?:sm|md):text-(?:3xl|4xl))?')
color_re = re.compile(r'(<h1\b[^>]*className="[^"]*)text-gray-800 dark:text-gray-(?:100|200)')

changed = []
for dirpath, _dirs, files in os.walk(ROOT):
    for name in files:
        if not name.endswith('.tsx'):
            continue
        path = os.path.join(dirpath, name)
        with io.open(path, 'r', encoding='utf-8') as f:
            src = f.read()
        new = size_re.sub(r'\1text-2xl sm:text-3xl', src)
        new = color_re.sub(r'\1text-gray-900 dark:text-gray-100', new)
        if new != src:
            with io.open(path, 'w', encoding='utf-8', newline='') as f:
                f.write(new)
            changed.append(path)

print('normalized:', len(changed))
for c in changed:
    print(' -', c)
