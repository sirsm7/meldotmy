import { buildFullEmail, normalizeSchoolName } from "./formatters.js";

export const MAX_BULK_MAPPING_FILE_BYTES = 2 * 1024 * 1024;

const ALLOWED_MAPPING_CSV_MIME_TYPES = Object.freeze([
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel"
]);

export function buildSchoolsMap(rows) {
  const map = new Map();
  if (!Array.isArray(rows)) {
    return map;
  }
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (row && row.nama_sekolah) {
      map.set(String(row.nama_sekolah), row);
    }
  }
  return map;
}

export function computePendingMappings(draftEditsMap, schoolsMap) {
  const items = [];
  if (!(draftEditsMap instanceof Map) || !(schoolsMap instanceof Map)) {
    return items;
  }
  draftEditsMap.forEach((rawTarget, oldName) => {
    const normalizedNew = normalizeSchoolName(rawTarget);
    if (normalizedNew && normalizedNew !== oldName && schoolsMap.has(oldName)) {
      const sourceObj = schoolsMap.get(oldName);
      const targetExists = schoolsMap.has(normalizedNew);
      items.push({
        nama_lama: oldName,
        nama_baharu: normalizedNew,
        action_type: targetExists ? "GABUNG" : "TUKAR_NAMA",
        affected_users: Number(sourceObj ? sourceObj.jumlah_pengguna : 0)
      });
    }
  });
  items.sort((a, b) => a.nama_lama.localeCompare(b.nama_lama, "ms"));
  return items;
}

export function getDelimaSuggestions(rows) {
  const list = [];
  if (!Array.isArray(rows)) {
    return list;
  }
  for (let i = 0; i < rows.length; i += 1) {
    const s = rows[i];
    const origName = String(s?.nama_sekolah || "");
    const status = String(s?.status_padanan_delima || "").toUpperCase();
    const candidate = normalizeSchoolName(s?.sekolah_delima_cadangan).toUpperCase();
    if (status === "CADANGAN_DELIMA" && candidate && candidate !== origName) {
      list.push(s);
    }
  }
  return list;
}

export function validateBulkMappingFile(file) {
  if (!file) {
    throw new Error("Sila pilih fail CSV pemetaan terlebih dahulu.");
  }

  const fileName = typeof file.name === "string" ? file.name.trim() : "";
  const rawFileType = typeof file.type === "string" ? file.type : "";
  const fileType = rawFileType.split(";")[0].trim().toLowerCase();
  const hasCsvExt = /\.csv$/i.test(fileName);
  const hasCsvMime =
    fileType === "" || ALLOWED_MAPPING_CSV_MIME_TYPES.includes(fileType);

  if (!hasCsvExt || !hasCsvMime) {
    throw new Error("Format fail tidak sah. Sila pilih fail berformat .csv sahaja.");
  }

  const fileSize = typeof file.size === "number" ? file.size : -1;
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    throw new Error("Fail CSV pemetaan kosong atau saiz fail tidak sah.");
  }

  if (fileSize > MAX_BULK_MAPPING_FILE_BYTES) {
    throw new Error(
      "Saiz fail CSV pemetaan melebihi had maksimum 2 MB yang dibenarkan."
    );
  }

  return true;
}

export function parseCsvLineCells(lineText) {
  const source = String(lineText || "");
  const cells = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === "\"") {
        if (i + 1 < source.length && source[i + 1] === "\"") {
          current += "\"";
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === "\"") {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Tanda petikan tidak ditutup pada baris pemetaan CSV.");
  }

  cells.push(current);
  return cells;
}

export function parseBulkMappingsText(rawText, schoolsMap) {
  const text = String(rawText || "").replace(/^\uFEFF/, "");
  if (text.length > MAX_BULK_MAPPING_FILE_BYTES) {
    throw new Error(
      "Saiz teks pemetaan CSV melebihi had maksimum 2 MB yang dibenarkan."
    );
  }
  const safeSchoolsMap = schoolsMap instanceof Map ? schoolsMap : new Map();
  const rawLines = text.split(/\r?\n/);
  const errors = [];
  const seenOld = new Set();
  const parsedItems = [];

  for (let i = 0; i < rawLines.length; i += 1) {
    const lineNo = i + 1;
    const trimmedLine = rawLines[i].trim();
    if (!trimmedLine) {
      continue;
    }

    let cells;
    try {
      cells = parseCsvLineCells(rawLines[i]);
    } catch (err) {
      errors.push(`Baris ${lineNo}: ${err.message}`);
      continue;
    }

    if (cells.length < 2) {
      errors.push(
        `Baris ${lineNo}: Mesti mengandungi 2 lajur dipisahkan koma (nama_lama,nama_baharu).`
      );
      continue;
    }

    const oldName = normalizeSchoolName(cells[0]);
    const newName = normalizeSchoolName(cells[1]);

    if (
      lineNo === 1 &&
      oldName.toLowerCase() === "nama_lama" &&
      newName.toLowerCase() === "nama_baharu"
    ) {
      continue;
    }

    if (!oldName || !newName) {
      errors.push(`Baris ${lineNo}: nama_lama atau nama_baharu tidak boleh kosong.`);
      continue;
    }

    if (oldName === newName) {
      errors.push(`Baris ${lineNo}: nama_baharu sama dengan nama_lama (${oldName}).`);
      continue;
    }

    if (seenOld.has(oldName)) {
      errors.push(`Baris ${lineNo}: Pendua nama_lama dikesan (${oldName}).`);
      continue;
    }
    seenOld.add(oldName);

    if (!safeSchoolsMap.has(oldName)) {
      errors.push(
        `Baris ${lineNo}: Sekolah asal '${oldName}' tiada dalam pangkalan data.`
      );
      continue;
    }

    const sourceObj = safeSchoolsMap.get(oldName);
    const targetExists = safeSchoolsMap.has(newName);
    parsedItems.push({
      nama_lama: oldName,
      nama_baharu: newName,
      action_type: targetExists ? "GABUNG" : "TUKAR_NAMA",
      affected_users: Number(sourceObj ? sourceObj.jumlah_pengguna : 0)
    });
  }

  if (errors.length > 0) {
    throw new Error(errors.slice(0, 8).join(" | "));
  }

  if (parsedItems.length === 0) {
    throw new Error("Tiada pasangan pemetaan nama_lama,nama_baharu yang sah ditemui.");
  }

  return parsedItems;
}

export function getEmailDisplay(record) {
  return buildFullEmail(record, "-");
}