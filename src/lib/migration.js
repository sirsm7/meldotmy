import { envReady, getSupabase, verifySuperAdminServer } from "./config.js";
import { clearAll } from "./idb-cache.js";
import { triggerFileDownload } from "./formatters.js";

export const APP_IDENTIFIER = "meldotmy-portal";
export const SCHEMA_VERSION = "1.0";
export const EXPORT_PAGE_SIZE = 1000;
export const IMPORT_BATCH_SIZE = 400;
export const MAX_JSON_FILE_BYTES = 50 * 1024 * 1024;

const ALLOWED_JSON_MIME_TYPES = Object.freeze([
  "application/json",
  "text/json"
]);

export const DEFAULT_TABLE_ORDER = Object.freeze([
  "meldotmy_sekolah",
  "meldotmy_pengguna"
]);

export const DECLARATIVE_SCHEMA = Object.freeze({
  meldotmy_sekolah: Object.freeze({
    table_name: "meldotmy_sekolah",
    primary_key: "id",
    unique_key: "nama_sekolah",
    headers: Object.freeze(["nama_sekolah"]),
    optional_headers: Object.freeze(["id", "created_at", "updated_at"]),
    foreign_keys: Object.freeze([])
  }),
  meldotmy_pengguna: Object.freeze({
    table_name: "meldotmy_pengguna",
    primary_key: "id",
    unique_key: "username",
    headers: Object.freeze([
      "nama_penuh",
      "no_kp",
      "username",
      "jenis_id",
      "nama_sekolah"
    ]),
    optional_headers: Object.freeze([
      "id",
      "sudah_maklum",
      "tarikh_maklum",
      "created_at",
      "updated_at"
    ]),
    foreign_keys: Object.freeze([
      Object.freeze({
        column: "nama_sekolah",
        references_table: "meldotmy_sekolah",
        references_column: "nama_sekolah"
      })
    ])
  })
});

let activeOperationController = null;
let operationInProgress = false;

function emitProgress(onProgress, phase, message, percent) {
  if (typeof onProgress === "function") {
    try {
      onProgress({
        phase,
        message,
        percent: typeof percent === "number"
          ? Math.max(0, Math.min(100, Math.round(percent)))
          : null
      });
    } catch (_) {}
  }
}

function throwIfAborted(signal) {
  if (signal && signal.aborted) {
    const abortErr = new Error("Operasi migrasi dibatalkan oleh pengguna.");
    abortErr.name = "AbortError";
    throw abortErr;
  }
}

function buildSchemaMap() {
  const resolved = {};
  const tableNames = Object.keys(DECLARATIVE_SCHEMA);
  for (let i = 0; i < tableNames.length; i += 1) {
    const name = tableNames[i];
    const base = DECLARATIVE_SCHEMA[name];
    resolved[name] = {
      table_name: base.table_name,
      primary_key: base.primary_key,
      unique_key: base.unique_key,
      headers: base.headers.slice(),
      optional_headers: base.optional_headers.slice(),
      foreign_keys: base.foreign_keys.slice()
    };
  }
  return resolved;
}

async function ensureSuperAdminAuthorized() {
  const adminUser = await verifySuperAdminServer();
  if (!adminUser) {
    throw new Error(
      "Akses ditolak. Hanya Super Admin berdaftar dan aktif dibenarkan menjalankan operasi sandaran atau pemulihan."
    );
  }
  return adminUser;
}

async function fetchAllRowsForTable(
  supabase,
  tableMeta,
  signal,
  onProgress,
  basePercent,
  spanPercent
) {
  const rows = [];
  let offset = 0;
  let totalEstimated = null;

  while (true) {
    throwIfAborted(signal);

    let query = supabase.rpc("meldotmy_export_json_page", {
      p_table: tableMeta.table_name,
      p_limit: EXPORT_PAGE_SIZE,
      p_offset: offset
    });

    if (signal && typeof query.abortSignal === "function") {
      query = query.abortSignal(signal);
    }

    const result = await query;
    if (result.error) {
      throw new Error(
        "Gagal membaca jadual " + tableMeta.table_name + ": " + result.error.message
      );
    }

    const payload = result.data && typeof result.data === "object" ? result.data : {};
    if (totalEstimated === null && typeof payload.total_count === "number") {
      totalEstimated = payload.total_count;
    }

    const batch = Array.isArray(payload.rows) ? payload.rows : [];
    for (let i = 0; i < batch.length; i += 1) {
      rows.push(batch[i]);
    }

    const ratio = totalEstimated && totalEstimated > 0
      ? Math.min(1, rows.length / totalEstimated)
      : 1;
    emitProgress(
      onProgress,
      "export",
      "Mengeksport " +
        tableMeta.table_name +
        " (" +
        rows.length +
        (totalEstimated ? "/" + totalEstimated : "") +
        " rekod)...",
      basePercent + ratio * spanPercent
    );

    if (batch.length < EXPORT_PAGE_SIZE) {
      break;
    }
    offset += EXPORT_PAGE_SIZE;
  }

  return rows;
}

export async function exportBackupJson(options = {}) {
  if (operationInProgress) {
    throw new Error("Operasi migrasi lain sedang dijalankan. Sila tunggu sehingga selesai.");
  }

  const opts = options && typeof options === "object" ? options : {};
  const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null;
  const controller = new AbortController();
  activeOperationController = controller;
  operationInProgress = true;

  try {
    emitProgress(
      onProgress,
      "export",
      "Mengesahkan kelayakan Super Admin & konfigurasi pangkalan data...",
      5
    );
    await envReady;
    await ensureSuperAdminAuthorized();
    throwIfAborted(controller.signal);

    const supabase = await getSupabase();
    const schemaMap = buildSchemaMap();
    const tableOrder = DEFAULT_TABLE_ORDER.slice();
    const exportedTables = {};
    const perTableSpan = 85 / tableOrder.length;

    for (let i = 0; i < tableOrder.length; i += 1) {
      const tableName = tableOrder[i];
      const tableMeta = schemaMap[tableName];
      const rows = await fetchAllRowsForTable(
        supabase,
        tableMeta,
        controller.signal,
        onProgress,
        10 + i * perTableSpan,
        perTableSpan
      );

      exportedTables[tableName] = {
        table_name: tableMeta.table_name,
        primary_key: tableMeta.primary_key,
        headers: tableMeta.headers.slice(),
        optional_headers: tableMeta.optional_headers.slice(),
        rows
      };
    }

    throwIfAborted(controller.signal);

    const exportedAt = new Date().toISOString();
    const backupDocument = {
      metadata: {
        app: APP_IDENTIFIER,
        schema_version: SCHEMA_VERSION,
        exported_at: exportedAt,
        table_order: tableOrder
      },
      tables: exportedTables
    };

    const stamp = exportedAt.replace(/[:.]/g, "-");
    const filename = "meldotmy-backup-" + stamp + ".json";

    emitProgress(onProgress, "export", "Menjana fail sandaran JSON...", 98);
    const serialized = JSON.stringify(backupDocument, null, 2);
    const blob = new Blob([serialized], { type: "application/json;charset=utf-8" });
    triggerFileDownload(blob, filename);
    emitProgress(onProgress, "export", "Eksport sandaran JSON selesai.", 100);

    return {
      ok: true,
      filename,
      metadata: backupDocument.metadata,
      counts: {
        meldotmy_sekolah: exportedTables.meldotmy_sekolah.rows.length,
        meldotmy_pengguna: exportedTables.meldotmy_pengguna.rows.length
      }
    };
  } finally {
    operationInProgress = false;
    activeOperationController = null;
  }
}

function validateAndNormalizeBackup(rawJson, schemaMap) {
  if (!rawJson || typeof rawJson !== "object" || Array.isArray(rawJson)) {
    throw new Error("Struktur akar fail JSON mestilah objek yang sah.");
  }

  const metadata = rawJson.metadata;
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new Error("Bahagian metadata tiada dalam fail sandaran JSON.");
  }

  if (metadata.app !== APP_IDENTIFIER) {
    throw new Error(
      "Pengenal aplikasi (metadata.app) tidak sepadan dengan portal meldotmy."
    );
  }

  if (metadata.schema_version !== SCHEMA_VERSION) {
    throw new Error(
      "Versi skema sandaran (metadata.schema_version) tidak disokong."
    );
  }

  if (!Array.isArray(metadata.table_order) || metadata.table_order.length === 0) {
    throw new Error("metadata.table_order tiada atau kosong.");
  }

  const tablesObj = rawJson.tables;
  if (!tablesObj || typeof tablesObj !== "object" || Array.isArray(tablesObj)) {
    throw new Error("Bahagian tables tiada atau tidak sah dalam fail sandaran JSON.");
  }

  for (let i = 0; i < DEFAULT_TABLE_ORDER.length; i += 1) {
    if (!metadata.table_order.includes(DEFAULT_TABLE_ORDER[i])) {
      throw new Error(
        "Jadual mandatori tiada dalam metadata.table_order: " + DEFAULT_TABLE_ORDER[i]
      );
    }
  }

  const orderedTables = DEFAULT_TABLE_ORDER.filter((tName) =>
    Object.prototype.hasOwnProperty.call(schemaMap, tName)
  );
  const normalizedByTable = {};

  for (let i = 0; i < orderedTables.length; i += 1) {
    const tableName = orderedTables[i];
    const expectedMeta = schemaMap[tableName];
    const incomingTable = Object.prototype.hasOwnProperty.call(tablesObj, tableName)
      ? tablesObj[tableName]
      : null;

    if (!incomingTable || typeof incomingTable !== "object") {
      throw new Error("Definisi jadual tiada untuk: " + tableName);
    }
    if (incomingTable.table_name !== tableName) {
      throw new Error("Ketidakpadanan table_name bagi jadual: " + tableName);
    }
    if (incomingTable.primary_key !== expectedMeta.primary_key) {
      throw new Error(
        "Ketidakpadanan primary_key bagi " +
          tableName +
          " (dijangka: " +
          expectedMeta.primary_key +
          ")."
      );
    }
    if (!Array.isArray(incomingTable.headers)) {
      throw new Error("Tatasusunan headers tiada bagi jadual: " + tableName);
    }

    for (let h = 0; h < expectedMeta.headers.length; h += 1) {
      const reqCol = expectedMeta.headers[h];
      if (!incomingTable.headers.includes(reqCol)) {
        throw new Error(
          "Lajur wajib '" + reqCol + "' tiada dalam headers jadual " + tableName + "."
        );
      }
    }

    if (!Array.isArray(incomingTable.rows)) {
      throw new Error("Tatasusunan rows tidak sah bagi jadual: " + tableName);
    }

    const allowedColumns = new Set(
      expectedMeta.headers.concat(expectedMeta.optional_headers)
    );
    const uniqueTracker = new Set();
    const pkTracker = new Set();
    const cleanedRows = [];

    for (let r = 0; r < incomingTable.rows.length; r += 1) {
      const rawRow = incomingTable.rows[r];
      if (!rawRow || typeof rawRow !== "object" || Array.isArray(rawRow)) {
        throw new Error(
          "Baris ke-" + (r + 1) + " dalam " + tableName + " bukan objek sah."
        );
      }

      const cleanRow = {};
      const rawKeys = Object.keys(rawRow);
      for (let k = 0; k < rawKeys.length; k += 1) {
        const colName = rawKeys[k];
        if (allowedColumns.has(colName) && rawRow[colName] !== undefined) {
          cleanRow[colName] = rawRow[colName];
        }
      }

      for (let h = 0; h < expectedMeta.headers.length; h += 1) {
        const reqField = expectedMeta.headers[h];
        const val = cleanRow[reqField];
        if (val === null || val === undefined || String(val).trim() === "") {
          throw new Error(
            "Nilai wajib '" +
              reqField +
              "' kosong pada baris ke-" +
              (r + 1) +
              " dalam " +
              tableName +
              "."
          );
        }
        if (typeof val === "string") {
          cleanRow[reqField] = val.trim();
        }
      }

      if (tableName === "meldotmy_pengguna") {
        cleanRow.no_kp = String(cleanRow.no_kp).replace(/[^0-9]/g, "");
        if (cleanRow.no_kp.length !== 12) {
          throw new Error(
            "Format no_kp tidak sah pada baris ke-" +
              (r + 1) +
              " dalam meldotmy_pengguna (mesti 12 digit)."
          );
        }
        cleanRow.username = String(cleanRow.username).trim().toLowerCase();
        cleanRow.jenis_id = String(cleanRow.jenis_id).trim().toUpperCase();
      }

      const pkVal = cleanRow[expectedMeta.primary_key];
      if (pkVal === null || pkVal === undefined || pkVal === "") {
        delete cleanRow[expectedMeta.primary_key];
      } else {
        const pkKey = String(pkVal);
        if (pkTracker.has(pkKey)) {
          throw new Error(
            "Nilai pendua primary_key '" + pkKey + "' dikesan dalam " + tableName + "."
          );
        }
        pkTracker.add(pkKey);
      }

      if (expectedMeta.unique_key && cleanRow[expectedMeta.unique_key] !== undefined) {
        const uVal = String(cleanRow[expectedMeta.unique_key]);
        if (uniqueTracker.has(uVal)) {
          throw new Error(
            "Nilai pendua kekangan UNIQUE '" +
              uVal +
              "' pada lajur " +
              expectedMeta.unique_key +
              " dalam " +
              tableName +
              "."
          );
        }
        uniqueTracker.add(uVal);
      }

      cleanedRows.push(cleanRow);
    }

    normalizedByTable[tableName] = {
      meta: expectedMeta,
      rows: cleanedRows
    };
  }

  const schoolRows = normalizedByTable.meldotmy_sekolah
    ? normalizedByTable.meldotmy_sekolah.rows
    : [];
  const userRows = normalizedByTable.meldotmy_pengguna
    ? normalizedByTable.meldotmy_pengguna.rows
    : [];
  const validSchoolSet = new Set();

  for (let i = 0; i < schoolRows.length; i += 1) {
    validSchoolSet.add(schoolRows[i].nama_sekolah);
  }

  for (let r = 0; r < userRows.length; r += 1) {
    if (!validSchoolSet.has(userRows[r].nama_sekolah)) {
      throw new Error(
        "Rujukan FOREIGN KEY tidak sah: sekolah '" +
          userRows[r].nama_sekolah +
          "' pada baris ke-" +
          (r + 1) +
          " tiada dalam meldotmy_sekolah."
      );
    }
  }

  return {
    tableOrder: orderedTables,
    normalizedByTable
  };
}

async function upsertTableBatches(
  supabase,
  tableBundle,
  signal,
  onProgress,
  basePercent,
  spanPercent
) {
  const meta = tableBundle.meta;
  const rows = tableBundle.rows;
  const total = rows.length;

  if (total === 0) {
    emitProgress(
      onProgress,
      "import",
      "Tiada rekod baharu untuk " + meta.table_name + ".",
      basePercent + spanPercent
    );
    return 0;
  }

  for (let offset = 0; offset < total; offset += IMPORT_BATCH_SIZE) {
    throwIfAborted(signal);

    const chunk = rows.slice(offset, offset + IMPORT_BATCH_SIZE);
    let query = supabase.rpc("meldotmy_import_json_batch", {
      p_table: meta.table_name,
      p_rows: chunk
    });

    if (signal && typeof query.abortSignal === "function") {
      query = query.abortSignal(signal);
    }

    const result = await query;
    if (result.error) {
      throw new Error(
        "Ralat upsert pada " +
          meta.table_name +
          " (kelompok " +
          (offset + 1) +
          "): " +
          result.error.message
      );
    }

    const processed = Math.min(total, offset + chunk.length);
    const ratio = processed / total;
    emitProgress(
      onProgress,
      "import",
      "Memulihkan " + meta.table_name + " (" + processed + "/" + total + " rekod)...",
      basePercent + ratio * spanPercent
    );
  }

  return total;
}

export async function importBackupJson(file, options = {}) {
  if (operationInProgress) {
    throw new Error("Operasi migrasi lain sedang dijalankan. Sila tunggu sehingga selesai.");
  }
  if (!file) {
    throw new Error("Sila pilih fail sandaran .json terlebih dahulu.");
  }

  const fileName = typeof file.name === "string" ? file.name.trim() : "";
  const rawFileType = typeof file.type === "string" ? file.type : "";
  const fileType = rawFileType.split(";")[0].trim().toLowerCase();
  const hasJsonExt = /\.json$/i.test(fileName);
  const hasJsonMime =
    fileType === "" || ALLOWED_JSON_MIME_TYPES.includes(fileType);

  if (!hasJsonExt || !hasJsonMime) {
    throw new Error("Format fail tidak sah. Hanya fail .json (application/json) dibenarkan.");
  }

  const fileSize = typeof file.size === "number" ? file.size : -1;
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    throw new Error("Fail sandaran JSON kosong atau saiz fail tidak sah.");
  }

  if (fileSize > MAX_JSON_FILE_BYTES) {
    throw new Error("Saiz fail sandaran JSON melebihi had maksimum 50 MB yang dibenarkan.");
  }

  const opts = options && typeof options === "object" ? options : {};
  const onProgress = typeof opts.onProgress === "function" ? opts.onProgress : null;
  const onCompleted = typeof opts.onCompleted === "function" ? opts.onCompleted : null;
  const controller = new AbortController();
  activeOperationController = controller;
  operationInProgress = true;

  try {
    emitProgress(onProgress, "import", "Mengesahkan kelayakan Super Admin...", 2);
    await envReady;
    await ensureSuperAdminAuthorized();
    throwIfAborted(controller.signal);

    emitProgress(onProgress, "import", "Membaca dan mengesahkan fail JSON...", 6);
    const rawText = await file.text();
    throwIfAborted(controller.signal);

    let parsedJson;
    try {
      parsedJson = JSON.parse(rawText);
    } catch (_) {
      throw new Error("Sintaks fail JSON rosak atau tidak dapat dihuraikan.");
    }

    const supabase = await getSupabase();
    const schemaMap = buildSchemaMap();

    emitProgress(
      onProgress,
      "import",
      "Mengesahkan skema, kekangan & integriti rujukan...",
      12
    );
    const validated = validateAndNormalizeBackup(parsedJson, schemaMap);
    const tableOrder = validated.tableOrder;
    const perTableSpan = 76 / tableOrder.length;
    const restoredCounts = {};

    for (let i = 0; i < tableOrder.length; i += 1) {
      const tName = tableOrder[i];
      const count = await upsertTableBatches(
        supabase,
        validated.normalizedByTable[tName],
        controller.signal,
        onProgress,
        15 + i * perTableSpan,
        perTableSpan
      );
      restoredCounts[tName] = count;
    }

    throwIfAborted(controller.signal);
    emitProgress(
      onProgress,
      "import",
      "Menyelaraskan jujukan ID pangkalan data (setval)...",
      93
    );

    let seqQuery = supabase.rpc("meldotmy_reset_sequences", {
      p_tables: tableOrder
    });
    if (typeof seqQuery.abortSignal === "function") {
      seqQuery = seqQuery.abortSignal(controller.signal);
    }

    const seqResult = await seqQuery;
    if (seqResult.error) {
      throw new Error(
        "Data dipulihkan tetapi tetapan semula jujukan gagal: " + seqResult.error.message
      );
    }

    emitProgress(
      onProgress,
      "import",
      "Membersihkan cache tempatan dan menyegarkan paparan...",
      97
    );
    await clearAll();

    if (typeof onCompleted === "function") {
      await onCompleted(restoredCounts);
    }

    emitProgress(
      onProgress,
      "import",
      "Pemulihan sandaran JSON selesai sepenuhnya.",
      100
    );

    return {
      ok: true,
      counts: restoredCounts,
      sequences: seqResult.data
    };
  } finally {
    operationInProgress = false;
    activeOperationController = null;
  }
}

export function cancelActiveOperation() {
  if (activeOperationController) {
    activeOperationController.abort();
    activeOperationController = null;
  }
}

export function isBusy() {
  return operationInProgress;
}