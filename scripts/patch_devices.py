from pathlib import Path

p = Path("backend/src/services/migrationService.ts")
lines = p.read_text(encoding="utf-8").splitlines(True)
out = []
i = 0
while i < len(lines):
    if lines[i].startswith("  const devices = await db.query"):
        while i < len(lines) and not (
            lines[i].startswith("  return {") and i + 1 < len(lines) and "id: row.id" in lines[i + 1]
        ):
            i += 1
        out.extend(
            [
                "  const devices: any[] = [];\n",
                "  for (const id of [row.source_device_id, row.destination_device_id].filter(Boolean)) {\n",
                "    const d = await db.queryOne(\n",
                "      'SELECT id, role, device_name, model, manufacturer, os_version, status, paired_at, last_seen_at FROM devices WHERE id = ?',\n",
                "      [id],\n",
                "    );\n",
                "    if (d) devices.push(d);\n",
                "  }\n",
                "\n",
            ]
        )
        continue
    out.append(lines[i])
    i += 1
p.write_text("".join(out), encoding="utf-8")
print("patched", p)
