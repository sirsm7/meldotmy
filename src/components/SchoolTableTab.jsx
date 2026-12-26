import { useId, useMemo, useRef } from "react";
import {
  Building2,
  Eye,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
import { formatNumber, normalizeSchoolName } from "../lib/formatters";
import { EmptyState } from "./EmptyState";

function toSafeCount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return num;
}

export function SchoolTableTab({
  schools = [],
  schoolsByName,
  combinedOptions = [],
  draftEdits,
  pendingMappings = [],
  searchQuery = "",
  filterMode = "all",
  isSubmitting = false,
  onSearchQueryChange,
  onFilterModeChange,
  onDraftChange,
  onRevertDraft,
  onResetDrafts,
  onPreviewBulkRename,
  onPreviewDeleteOrphan,
  onOpenSchoolUsersTransfer
}) {
  const searchInputRef = useRef(null);
  const datalistId = useId();
  const searchInputId = useId();
  const filterSelectId = useId();

  const schoolLookup = useMemo(() => {
    if (schoolsByName instanceof Map) {
      return schoolsByName;
    }
    const map = new Map();
    for (let i = 0; i < schools.length; i += 1) {
      const name = schools[i]?.nama_sekolah ? String(schools[i].nama_sekolah) : "";
      if (name) {
        map.set(name, schools[i]);
      }
    }
    return map;
  }, [schools, schoolsByName]);

  const editsMap = useMemo(
    () => (draftEdits instanceof Map ? draftEdits : new Map()),
    [draftEdits]
  );

  const delimaCounts = useMemo(() => {
    let mismatch = 0;
    let aligned = 0;
    let unmatched = 0;

    for (let i = 0; i < schools.length; i += 1) {
      const item = schools[i];
      const origName = String(item?.nama_sekolah || "");
      const status = String(item?.status_padanan_delima || "TIADA_PADANAN").toUpperCase();
      const candidate = normalizeSchoolName(item?.sekolah_delima_cadangan).toUpperCase();

      if (status === "SELARAS") {
        aligned += 1;
      } else if (status === "CADANGAN_DELIMA" && candidate && candidate !== origName) {
        mismatch += 1;
      } else {
        unmatched += 1;
      }
    }

    return { mismatch, aligned, unmatched };
  }, [schools]);

  const filteredSchools = useMemo(() => {
    const query = String(searchQuery || "").trim().toUpperCase();
    const list = [];

    for (let i = 0; i < schools.length; i += 1) {
      const item = schools[i];
      const origName = String(item?.nama_sekolah || "");
      const totalUsers = toSafeCount(item?.jumlah_pengguna);
      const currentDraft = editsMap.has(origName) ? String(editsMap.get(origName) ?? "") : origName;
      const normalizedDraft = normalizeSchoolName(currentDraft);
      const isModified = normalizedDraft !== "" && normalizedDraft !== origName;
      const delimaStatus = String(item?.status_padanan_delima || "TIADA_PADANAN").toUpperCase();
      const delimaCandidate = normalizeSchoolName(item?.sekolah_delima_cadangan).toUpperCase();
      const hasSuggestion =
        delimaStatus === "CADANGAN_DELIMA" &&
        delimaCandidate !== "" &&
        delimaCandidate !== origName;

      if (filterMode === "with_users" && totalUsers === 0) {
        continue;
      }
      if (filterMode === "orphan" && totalUsers > 0) {
        continue;
      }
      if (filterMode === "modified" && !isModified) {
        continue;
      }
      if (filterMode === "delima_mismatch" && !hasSuggestion) {
        continue;
      }
      if (filterMode === "delima_aligned" && delimaStatus !== "SELARAS") {
        continue;
      }
      if (filterMode === "delima_unmatched" && (delimaStatus === "SELARAS" || hasSuggestion)) {
        continue;
      }

      if (query) {
        const origUpper = origName.toUpperCase();
        const editUpper = currentDraft.toUpperCase();
        if (
          !origUpper.includes(query) &&
          !editUpper.includes(query) &&
          !delimaCandidate.includes(query)
        ) {
          continue;
        }
      }

      list.push(item);
    }

    return list;
  }, [schools, editsMap, searchQuery, filterMode]);

  function handleDraftInputChange(origName, event) {
    const el = event.target;
    const rawVal = String(el.value || "");
    const upperVal = rawVal.toUpperCase();
    const selStart = el.selectionStart;
    const selEnd = el.selectionEnd;

    if (rawVal !== upperVal && typeof selStart === "number" && typeof selEnd === "number") {
      window.requestAnimationFrame(() => {
        if (document.activeElement === el && typeof el.setSelectionRange === "function") {
          el.setSelectionRange(selStart, selEnd);
        }
      });
    }

    const normalized = normalizeSchoolName(upperVal);
    if (normalized === origName) {
      onRevertDraft?.(origName);
      return;
    }

    onDraftChange?.(origName, upperVal);
  }

  function handleDraftInputBlur(origName, currentDraft) {
    const normalized = normalizeSchoolName(currentDraft);
    if (!normalized || normalized === origName) {
      onRevertDraft?.(origName);
    }
  }

  const pendingCount = pendingMappings.length;

  return (
    <div className="space-y-4">
      <datalist id={datalistId}>
        {combinedOptions.map((optionName) => (
          <option key={optionName} value={optionName} />
        ))}
      </datalist>

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={searchInputId} className="sr-only">
            Cari nama sekolah semasa atau cadangan DELIMa
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            id={searchInputId}
            type="search"
            autoComplete="off"
            value={searchQuery}
            onChange={(event) => onSearchQueryChange?.(event.target.value)}
            placeholder="Cari nama sekolah semasa atau cadangan DELIMa..."
            className={`min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 text-base text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm ${
              searchQuery ? "pr-11" : "pr-3.5"
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                onSearchQueryChange?.("");
                searchInputRef.current?.focus();
              }}
              aria-label="Kosongkan carian sekolah"
              className="absolute top-1/2 right-0 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-r-xl text-slate-400 transition-colors duration-150 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 dark:text-slate-400 dark:hover:text-slate-100 dark:focus-visible:ring-sky-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={filterSelectId} className="sr-only">
            Tapisan senarai sekolah
          </label>
          <select
            id={filterSelectId}
            value={filterMode}
            onChange={(event) => onFilterModeChange?.(event.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-semibold text-slate-700 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:w-auto sm:text-sm"
          >
            <option value="all">Semua Sekolah ({formatNumber(schools.length)})</option>
            <option value="delima_mismatch">
              Belum Selaras DELIMa ({formatNumber(delimaCounts.mismatch)})
            </option>
            <option value="delima_aligned">
              Selaras DELIMa ({formatNumber(delimaCounts.aligned)})
            </option>
            <option value="delima_unmatched">
              Tiada Padanan DELIMa ({formatNumber(delimaCounts.unmatched)})
            </option>
            <option value="with_users">Mempunyai Pengguna (&gt; 0)</option>
            <option value="orphan">Sekolah Kosong (0 Pengguna)</option>
            <option value="modified">Draf Diubahsuai ({formatNumber(pendingCount)})</option>
          </select>
        </div>
      </div>

      {filteredSchools.length === 0 ? (
        schools.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="Tiada rekod sekolah ditemui"
            description="Senarai sekolah rasmi masih kosong buat masa ini."
            tone="neutral"
            compact
          />
        ) : (
          <EmptyState
            icon={Search}
            title="Tiada sekolah sepadan ditemui"
            description="Tiada rekod sekolah sepadan dengan tapisan atau kata kunci carian semasa."
            actionLabel="Set Semula Carian & Tapisan"
            actionIcon={RotateCcw}
            onAction={() => {
              onSearchQueryChange?.("");
              onFilterModeChange?.("all");
              searchInputRef.current?.focus();
            }}
            tone="accent"
            compact
          />
        )
      ) : (
        <div className="custom-scrollbar max-h-[460px] overflow-auto rounded-xl border border-slate-200/80 dark:border-slate-700/80">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-700/80 sm:text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <tr>
                <th scope="col" className="w-12 px-3 py-3 font-semibold">
                  Bil.
                </th>
                <th scope="col" className="min-w-[210px] px-3 py-3 font-semibold">
                  Nama Sekolah Semasa
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3 font-semibold">
                  Statistik Pengguna
                </th>
                <th scope="col" className="min-w-[260px] px-3 py-3 font-semibold">
                  Nama Sekolah Baharu (Sunting / Pilih untuk Gabung)
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-3 text-right font-semibold">
                  Status / Tindakan
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
              {filteredSchools.map((item, index) => {
                const origName = String(item?.nama_sekolah || "");
                const totalUsers = toSafeCount(item?.jumlah_pengguna);
                const currentDraft = editsMap.has(origName)
                  ? String(editsMap.get(origName) ?? "")
                  : origName;
                const normalizedDraft = normalizeSchoolName(currentDraft);
                const isChanged = normalizedDraft !== "" && normalizedDraft !== origName;
                const isMerge = isChanged && schoolLookup.has(normalizedDraft);

                const delimaStatus = String(
                  item?.status_padanan_delima || "TIADA_PADANAN"
                ).toUpperCase();
                const delimaCandidate = normalizeSchoolName(
                  item?.sekolah_delima_cadangan
                ).toUpperCase();
                const delimaMatchedIds = toSafeCount(item?.bilangan_padanan_delima);
                const hasDelimaSuggestion =
                  delimaStatus === "CADANGAN_DELIMA" &&
                  delimaCandidate !== "" &&
                  delimaCandidate !== origName;

                return (
                  <tr
                    key={origName || `school-${index}`}
                    className={
                      isChanged
                        ? "bg-sky-50/45 transition-colors duration-150 dark:bg-sky-950/30"
                        : "transition-colors duration-150 hover:bg-slate-50/85 dark:hover:bg-slate-800/45"
                    }
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-500 tabular-nums dark:text-slate-400">
                      {index + 1}
                    </td>

                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        title="Klik untuk senarai pemilik ID & pindah sekolah"
                        onClick={() => onOpenSchoolUsersTransfer?.(origName)}
                        className="-mx-1.5 inline-flex min-h-[44px] max-w-full items-center rounded-lg px-1.5 py-2 text-left font-semibold text-sky-700 underline decoration-sky-300 underline-offset-2 transition-colors duration-150 hover:text-sky-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:text-sky-400 dark:decoration-sky-700 dark:hover:text-sky-300 dark:focus-visible:ring-sky-400"
                      >
                        {origName}
                      </button>

                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        Klik nama sekolah untuk tanda &amp; pindah pemilik ID
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {delimaStatus === "SELARAS" ? (
                          <span className="inline-flex items-center rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 tabular-nums dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-300">
                            {delimaMatchedIds > 0
                              ? `Selaras DELIMa (${formatNumber(delimaMatchedIds)} ID)`
                              : "Selaras DELIMa"}
                          </span>
                        ) : hasDelimaSuggestion ? (
                          <span className="inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 tabular-nums dark:border-amber-700/80 dark:bg-amber-950/60 dark:text-amber-300">
                            {delimaMatchedIds > 0
                              ? `Cadangan DELIMa: ${delimaCandidate} (${formatNumber(delimaMatchedIds)} ID)`
                              : `Cadangan DELIMa: ${delimaCandidate}`}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                            Tiada Padanan DELIMa
                          </span>
                        )}

                        {totalUsers === 0 && (
                          <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300">
                            Tiada Pengguna (0 Akaun)
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 text-xs">
                      <p className="font-mono font-bold text-slate-800 tabular-nums dark:text-slate-100">
                        {formatNumber(totalUsers)} Pengguna
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        G: {formatNumber(item?.jumlah_guru)} | P: {formatNumber(item?.jumlah_pelajar)} | Maklum: {formatNumber(item?.sudah_maklum)}
                      </p>
                    </td>

                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        list={datalistId}
                        disabled={isSubmitting}
                        value={currentDraft}
                        aria-label={`Nama sekolah baharu bagi ${origName}`}
                        onChange={(event) => handleDraftInputChange(origName, event)}
                        onBlur={() => handleDraftInputBlur(origName, currentDraft)}
                        className={`min-h-[44px] w-full rounded-lg border px-3 py-1.5 text-base transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-sky-400/25 sm:text-sm ${
                          isChanged
                            ? "border-sky-500 bg-white font-semibold text-sky-900 focus:border-sky-700 dark:border-sky-400 dark:bg-slate-800 dark:text-sky-200"
                            : "border-slate-300 bg-white text-slate-800 focus:border-sky-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-sky-400"
                        }`}
                      />
                    </td>

                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      {isChanged ? (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-1 text-[11px] font-semibold ${
                              isMerge
                                ? "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300"
                                : "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
                            }`}
                          >
                            {isMerge ? "Gabung" : "Tukar Nama"}
                          </span>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => onRevertDraft?.(origName)}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Batal</span>
                          </button>
                        </div>
                      ) : hasDelimaSuggestion || totalUsers === 0 ? (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {hasDelimaSuggestion && (
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => onDraftChange?.(origName, delimaCandidate)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 transition-colors duration-150 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-teal-700/80 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60"
                            >
                              <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Guna Nama DELIMa</span>
                            </button>
                          )}
                          {totalUsers === 0 && (
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => onPreviewDeleteOrphan?.(origName)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition-colors duration-150 hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
                            >
                              <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Padam Kosong</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">Kekal</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/55">
        <p className="text-xs font-medium text-slate-700 tabular-nums dark:text-slate-200">
          {pendingCount > 0
            ? `${formatNumber(pendingCount)} nama sekolah telah diubah suai dalam draf semasa.`
            : "Sunting nama sekolah pada lajur kanan untuk menukar nama atau menggabungkan rekod pendua."}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {pendingCount > 0 && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => onResetDrafts?.()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Set Semula Draf</span>
            </button>
          )}

          <button
            type="button"
            disabled={isSubmitting || pendingCount === 0}
            onClick={() => onPreviewBulkRename?.(pendingMappings)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-1 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-900"
          >
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="tabular-nums">
              Semak Pratonton ({formatNumber(pendingCount)} Perubahan)
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default SchoolTableTab;