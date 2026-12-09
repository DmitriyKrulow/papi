import re

filepath = r"F:\Code\papi\backend\src\presentation\http\routers\admin_import.py"

with open(filepath, 'r', encoding='utf-8') as f:
    lines = f.readlines()

# Find and replace the room update section
new_lines = []
i = 0
while i < len(lines):
    line = lines[i]
    
    # Check if this is the room update section
    if '# Обновляем помещение' in line:
        # Add the new room update logic
        new_lines.append('            # Обновляем помещение\n')
        new_lines.append('            if room_name and room_name.strip():\n')
        new_lines.append('                room_name = room_name.strip()\n')
        new_lines.append('                logger.info(f"Processing room_name: \'{room_name}\' for asset {inv_number}")\n')
        new_lines.append('                \n')
        new_lines.append('                # Сначала проверяем точное совпадение\n')
        new_lines.append('                if room_name in rooms_dict:\n')
        new_lines.append('                    room = rooms_dict[room_name]\n')
        new_lines.append('                    asset.location_address = room.name\n')
        new_lines.append('                    asset.room_id = room.id\n')
        new_lines.append('                    logger.info(f"Found exact room match: {room.name}")\n')
        new_lines.append('                else:\n')
        new_lines.append('                    # Проверяем по первому слову (например, "203" из "УВМ - 203 - 2 (1)")\n')
        new_lines.append('                    first_word = room_name.split()[0] if room_name.split() else \'\'\n')
        new_lines.append('                    found_room = False\n')
        new_lines.append('                    if first_word:\n')
        new_lines.append('                        for db_room_name, room in rooms_dict.items():\n')
        new_lines.append('                            if db_room_name and first_word.lower() in db_room_name.lower():\n')
        new_lines.append('                                logger.info(f"Found room by first word \'{first_word}\': {db_room_name}")\n')
        new_lines.append('                                asset.location_address = room.name\n')
        new_lines.append('                                asset.room_id = room.id\n')
        new_lines.append('                                found_room = True\n')
        new_lines.append('                                break\n')
        new_lines.append('                    \n')
        new_lines.append('                    # Если не нашли по первому слову, ищем частичное совпадение\n')
        new_lines.append('                    if not found_room:\n')
        new_lines.append('                        for db_room_name, room in rooms_dict.items():\n')
        new_lines.append('                            if db_room_name and room_name.lower() in db_room_name.lower():\n')
        new_lines.append('                                logger.info(f"Found room by partial match: {db_room_name}")\n')
        new_lines.append('                                asset.location_address = room.name\n')
        new_lines.append('                                asset.room_id = room.id\n')
        new_lines.append('                                found_room = True\n')
        new_lines.append('                                break\n')
        new_lines.append('                    \n')
        new_lines.append('                    if not found_room:\n')
        new_lines.append('                        available_rooms = list(rooms_dict.keys())[:10]\n')
        new_lines.append('                        error_msg = f"Строка {row_idx}: Помещение \'{room_name}\' не найдено. Доступные: {", ".join(available_rooms)}"\n')
        new_lines.append('                        logger.warning(error_msg)\n')
        new_lines.append('                        results["errors"].append(error_msg)\n')
        new_lines.append('                        if not skip_errors:\n')
        new_lines.append('                            db.rollback()\n')
        new_lines.append('                            return StreamingResponse(\n')
        new_lines.append('                                iter([json.dumps({"status": "error", "results": results}, ensure_ascii=False).encode()]),\n')
        new_lines.append('                                media_type="text/plain"\n')
        new_lines.append('                            )\n')
        new_lines.append('                        continue\n')
        new_lines.append('            else:\n')
        new_lines.append('                logger.info(f"No room_name provided for asset {inv_number}, room_name value: \'{room_name}\'")\n')
        
        # Skip old lines until we find the next section
        i += 1
        while i < len(lines) and 'results["updated"] += 1' not in lines[i]:
            i += 1
        continue
    
    new_lines.append(line)
    i += 1

with open(filepath, 'w', encoding='utf-8') as f:
    f.writelines(new_lines)

print(f"Updated {filepath}")
