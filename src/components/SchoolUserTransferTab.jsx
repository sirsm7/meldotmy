import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  X
} from "lucide-react";
import {
  buildFullEmail,
  formatNumber,
  formatTimestamp,
  maskNoKp,
  normalizeSchoolName
} from "../lib/formatters";
import { EmptyState } from "./EmptyState";
import { SkeletonTableRows } from "./Skeleton";

function applyUppercaseWithCursor(event, onValue) {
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

  onValue(upperVal);
}

function RoleBadge({ jenisId }) {
  const roleVal = String(jenisId || "PENGGUNA").toUpperCase();
  const isGuru = roleVal === "GURU";
  return (
    <span
      className={`mt-0.5 inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${
        isGuru
          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
          : "bg-sky-50 text-sky-700 dark:bg-sky-950/70 dark:text-sky-400"
      }`}
    >
      {roleVal}
    </span>
  );
}

function TargetSchoolValidationHint({
  normTarget,
  isSame,
  isOfficial,
  isNew,
  allowCreateNew,
  disabled,
  checkboxId,
  onAllowCreateNewChange
}) {
  if (!normTarget) {
    return (
      <p className="text-xs text-slate-600 dark:text-slate-400">
        Pilih nama sekolah destinasi daripada senarai cadangan rasmi atau taip nama sekolah baharu.
      </p>
    );
  }

  if (isSame) {
    return (
      <p className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-800/80 dark:bg-amber-950/50 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Nama sekolah destinasi sama dengan sekolah semasa pemilik ID.</span>
      </p>
    );
  }

  if (isOfficial) {
    return (
      <p className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/50 dark:text-emerald-200">
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span className="break-words">Sekolah rasmi sedia ada disahkan ({normTarget}).</span>
      </p>
    );
  }

  if (isNew) {
    return (
      <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50/90 p-3 text-xs text-amber-950 dark:border-amber-700/80 dark:bg-amber-950/55 dark:text-amber-100">
        <p className="break-words font-semibold">
          Sekolah &ldquo;{normTarget}&rdquo; belum wujud dalam senarai rasmi pangkalan data.
        </p>
        <label
          htmlFor={checkboxId}
          className={`flex min-h-[44px] items-start gap-2.5 py-1 ${
            disabled ? "cursor-not-allowed opacity-70" : "cursor-pointer"
          }`}
        >
          <input
            id={checkboxId}
            type="checkbox"
            checked={Boolean(allowCreateNew)}
            disabled={disabled}
            onChange={(event) => onAllowCreateNewChange?.(Boolean(event.target.checked))}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-amber-400 accent-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 disabled:cursor-not-allowed disabled:opacity-60 dark:accent-sky-400 dark:focus-visible:ring-sky-400"
          />
          <span className="leading-snug">
            Saya sahkan nama sekolah baharu ini tepat dan benarkan pendaftaran sekolah baharu ke dalam senarai rasmi.
          </span>
        </label>
      </div>
    );
  }

  return null;
}

export function SchoolUserTransferTab({
  schools = [],
  schoolsByName,
  combinedOptions = [],
  isSubmitting = false,
  userSearchQuery = "",
  userSearchResults = [],
  selectedUserRecord = null,
  userTargetSchool = "",
  allowCreateNewSchool = false,
  isSearchingUser = false,
  onUserSearchQueryChange,
  onSearchUsers,
  onResetUserSearch,
  onSelectUser,
  onUserTargetSchoolChange,
  onAllowCreateNewSchoolChange,
  onSubmitUserSchoolUpdate,
  bulkUserSchoolName = "",
  bulkSchoolUsers = [],
  selectedBulkUserIds,
  bulkUserFilterQuery = "",
  bulkUserRoleFilter = "all",
  bulkUserTargetSchool = "",
  bulkUserAllowCreateNewSchool = false,
  isLoadingSchoolUsers = false,
  onLoadSchoolUsers,
  onCloseBulkSchoolView,
  onBulkUserFilterQueryChange,
  onBulkUserRoleFilterChange,
  onToggleBulkUser,
  onSetBulkSelectionForIds,
  onClearBulkSelection,
  onBulkUserTargetSchoolChange,
  onBulkUserAllowCreateNewSchoolChange,
  onSubmitBulkTransfer
}) {
  const [pickerSchool, setPickerSchool] = useState(bulkUserSchoolName || "");

  const masterCheckboxRef = useRef(null);
  const filterInputRef = useRef(null);

  const datalistId = useId();
  const userSearchInputId = useId();
  const userTargetInputId = useId();
  const userConfirmNewId = useId();
  const schoolPickerInputId = useId();
  const bulkFilterInputId = useId();
  const bulkRoleSelectId = useId();
  const bulkTargetInputId = useId();
  const bulkConfirmNewId = useId();

  useEffect(() => {
    setPickerSchool(bulkUserSchoolName || "");
  }, [bulkUserSchoolName]);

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

  const selectedSet = useMemo(() => {
    if (selectedBulkUserIds instanceof Set) {
      return selectedBulkUserIds;
    }
    if (Array.isArray(selectedBulkUserIds)) {
      return new Set(selectedBulkUserIds);
    }
    return new Set();
  }, [selectedBulkUserIds]);

  const selectedCount = selectedSet.size;
  const currentBulkSchoolNorm = normalizeSchoolName(bulkUserSchoolName).toUpperCase();

  const pindahDelimaIds = useMemo(() => {
    const ids = [];
    for (let i = 0; i < bulkSchoolUsers.length; i += 1) {
      const u = bulkSchoolUsers[i];
      if (String(u?.status_padanan_delima || "").toUpperCase() === "PINDAH_SEKOLAH") {
        ids.push(u.id);
      }
    }
    return ids;
  }, [bulkSchoolUsers]);

  const filteredBulkUsers = useMemo(() => {
    const q = String(bulkUserFilterQuery || "").trim().toUpperCase();
    const list = [];

    for (let i = 0; i < bulkSchoolUsers.length; i += 1) {
      const u = bulkSchoolUsers[i];
      const roleUpper = String(u?.jenis_id || "").toUpperCase();
      const delimaStatus = String(u?.status_padanan_delima || "TIADA").toUpperCase();
      const isConfirmed = Boolean(u?.sudah_maklum);
      const isChecked = selectedSet.has(u?.id);

      if (bulkUserRoleFilter === "guru" && roleUpper !== "GURU") {
        continue;
      }
      if (bulkUserRoleFilter === "pelajar" && roleUpper !== "PELAJAR") {
        continue;
      }
      if (bulkUserRoleFilter === "pindah_delima" && delimaStatus !== "PINDAH_SEKOLAH") {
        continue;
      }
      if (bulkUserRoleFilter === "sudah_maklum" && !isConfirmed) {
        continue;
      }
      if (bulkUserRoleFilter === "belum_maklum" && isConfirmed) {
        continue;
      }
      if (bulkUserRoleFilter === "selected" && !isChecked) {
        continue;
      }

      if (q) {
        const idStr = String(u?.id ?? "");
        const nameStr = String(u?.nama_penuh || "").toUpperCase();
        const kpMaskedStr = maskNoKp(u?.no_kp).toUpperCase();
        const rawKpStr = String(u?.no_kp || "").toUpperCase();
        const userStr = String(u?.username || "").toUpperCase();
        const emailStr = (buildFullEmail(u) || "").toUpperCase();
        const delimaStr = String(u?.emel_delima || "").toUpperCase();
        const delimaSchoolStr = String(u?.sekolah_delima || "").toUpperCase();

        if (
          !idStr.includes(q) &&
          !nameStr.includes(q) &&
          !kpMaskedStr.includes(q) &&
          !rawKpStr.includes(q) &&
          !userStr.includes(q) &&
          !emailStr.includes(q) &&
          !delimaStr.includes(q) &&
          !delimaSchoolStr.includes(q)
        ) {
          continue;
        }
      }

      list.push(u);
    }

    return list;
  }, [bulkSchoolUsers, bulkUserFilterQuery, bulkUserRoleFilter, selectedSet]);

  const visibleCheckedCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < filteredBulkUsers.length; i += 1) {
      if (selectedSet.has(filteredBulkUsers[i]?.id)) {
        count += 1;
      }
    }
    return count;
  }, [filteredBulkUsers, selectedSet]);

  const isAllVisibleChecked =
    filteredBulkUsers.length > 0 && visibleCheckedCount === filteredBulkUsers.length;
  const isSomeVisibleChecked =
    visibleCheckedCount > 0 && visibleCheckedCount < filteredBulkUsers.length;

  useEffect(() => {
    if (masterCheckboxRef.current) {
      masterCheckboxRef.current.indeterminate = isSomeVisibleChecked;
    }
  }, [isSomeVisibleChecked]);

  const singleDelimaSuggestion = useMemo(() => {
    if (selectedCount === 0) {
      return "";
    }
    const delimaCounts = new Map();
    for (let i = 0; i < bulkSchoolUsers.length; i += 1) {
      const u = bulkSchoolUsers[i];
      if (selectedSet.has(u?.id) && u?.sekolah_delima) {
        const dSchool = normalizeSchoolName(u.sekolah_delima).toUpperCase();
        if (dSchool && dSchool !== currentBulkSchoolNorm) {
          delimaCounts.set(dSchool, (delimaCounts.get(dSchool) || 0) + 1);
        }
      }
    }
    if (delimaCounts.size === 1) {
      return Array.from(delimaCounts.keys())[0];
    }
    return "";
  }, [bulkSchoolUsers, selectedSet, selectedCount, currentBulkSchoolNorm]);

  const userCurrentSchoolNorm = normalizeSchoolName(selectedUserRecord?.nama_sekolah).toUpperCase();
  const userDelimaSchoolNorm = normalizeSchoolName(selectedUserRecord?.sekolah_delima).toUpperCase();
  const userTargetNorm = normalizeSchoolName(userTargetSchool).toUpperCase();
  const isUserTargetSame = userTargetNorm !== "" && userTargetNorm === userCurrentSchoolNorm;
  const isUserTargetOfficial = userTargetNorm !== "" && schoolLookup.has(userTargetNorm);
  const isUserTargetNew = userTargetNorm !== "" && !isUserTargetSame && !isUserTargetOfficial;
  const canSubmitUserUpdate =
    !isSubmitting &&
    Boolean(selectedUserRecord) &&
    userTargetNorm !== "" &&
    !isUserTargetSame &&
    (isUserTargetOfficial || allowCreateNewSchool);

  const bulkTargetNorm = normalizeSchoolName(bulkUserTargetSchool).toUpperCase();
  const isBulkTargetSame = bulkTargetNorm !== "" && bulkTargetNorm === currentBulkSchoolNorm;
  const isBulkTargetOfficial = bulkTargetNorm !== "" && schoolLookup.has(bulkTargetNorm);
  const isBulkTargetNew = bulkTargetNorm !== "" && !isBulkTargetSame && !isBulkTargetOfficial;
  const canSubmitBulkTransfer =
    !isSubmitting &&
    selectedCount > 0 &&
    bulkTargetNorm !== "" &&
    !isBulkTargetSame &&
    (isBulkTargetOfficial || bulkUserAllowCreateNewSchool);

  function handleUserSearchSubmit(event) {
    event.preventDefault();
    onSearchUsers?.(userSearchQuery);
  }

  function handleUserTargetChange(event) {
    applyUppercaseWithCursor(event, (upperVal) => {
      const normNow = normalizeSchoolName(upperVal).toUpperCase();
      if (schoolLookup.has(normNow) && allowCreateNewSchool) {
        onAllowCreateNewSchoolChange?.(false);
      }
      onUserTargetSchoolChange?.(upperVal);
    });
  }

  function handlePickerSubmit(event) {
    event.preventDefault();
    onLoadSchoolUsers?.(pickerSchool);
  }

  function handleBulkTargetChange(event) {
    applyUppercaseWithCursor(event, (upperVal) => {
      const normNow = normalizeSchoolName(upperVal).toUpperCase();
      if (schoolLookup.has(normNow) && bulkUserAllowCreateNewSchool) {
        onBulkUserAllowCreateNewSchoolChange?.(false);
      }
      onBulkUserTargetSchoolChange?.(upperVal);
    });
  }

  const showUserResetButton =
    userSearchResults.length > 0 || Boolean(selectedUserRecord) || Boolean(userSearchQuery);

  return (
    <div className="space-y-5">
      <datalist id={datalistId}>
        {combinedOptions.map((optionName) => (
          <option key={optionName} value={optionName} />
        ))}
      </datalist>

      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/75 p-4 dark:border-slate-700/80 dark:bg-slate-800/50">
        <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          Cari pemilik ID emel individu menggunakan username, alamat emel @melaka.my, No. Kad Pengenalan (12 digit), atau nama penuh untuk membetulkan penetapan sekolah bagi pengguna tersebut sahaja.
        </p>

        <form
          onSubmit={handleUserSearchSubmit}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <div className="relative min-w-0 flex-1">
            <label htmlFor={userSearchInputId} className="sr-only">
              Cari username, emel @melaka.my, No. KP atau nama penuh
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              id={userSearchInputId}
              type="search"
              autoComplete="off"
              disabled={isSearchingUser || isSubmitting}
              value={userSearchQuery}
              onChange={(event) => onUserSearchQueryChange?.(event.target.value)}
              placeholder="Cari username, emel @melaka.my, No. KP atau nama penuh..."
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pr-3.5 pl-10 text-base text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={isSearchingUser || isSubmitting}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-sky-700 px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-sky-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-1 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-900"
            >
              {isSearchingUser ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Search className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{isSearchingUser ? "Mencari..." : "Cari Pemilik ID"}</span>
            </button>

            {showUserResetButton && (
              <button
                type="button"
                disabled={isSearchingUser || isSubmitting}
                onClick={() => onResetUserSearch?.()}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Set Semula</span>
              </button>
            )}
          </div>
        </form>
      </div>

      {userSearchResults.length > 0 && (
        <div className="custom-scrollbar overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-700/80">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-700/80 sm:text-sm">
            <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <tr>
                <th scope="col" className="w-16 px-3 py-2.5 font-semibold">
                  ID
                </th>
                <th scope="col" className="min-w-[170px] px-3 py-2.5 font-semibold">
                  Nama Penuh
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-semibold">
                  No. KP
                </th>
                <th scope="col" className="min-w-[180px] px-3 py-2.5 font-semibold">
                  Emel @melaka.my
                </th>
                <th scope="col" className="min-w-[190px] px-3 py-2.5 font-semibold">
                  Sekolah Semasa
                </th>
                <th scope="col" className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">
                  Tindakan
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
              {userSearchResults.map((rec, index) => {
                const isSelected = Boolean(
                  selectedUserRecord && selectedUserRecord.id === rec?.id
                );
                return (
                  <tr
                    key={rec?.id ?? `search-user-${index}`}
                    className={
                      isSelected
                        ? "bg-sky-50/70 transition-colors duration-150 dark:bg-sky-950/35"
                        : "transition-colors duration-150 hover:bg-slate-50/90 dark:hover:bg-slate-800/45"
                    }
                  >
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-bold text-slate-700 tabular-nums dark:text-slate-200">
                      #{String(rec?.id ?? "-")}
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {rec?.nama_penuh || "-"}
                      </p>
                      <RoleBadge jenisId={rec?.jenis_id} />
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-700 tabular-nums dark:text-slate-300">
                      {maskNoKp(rec?.no_kp)}
                    </td>
                    <td className="break-all px-3 py-2.5 font-mono text-xs font-semibold text-sky-700 dark:text-sky-400">
                      {buildFullEmail(rec) || "-"}
                    </td>
                    <td className="px-3 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                      {rec?.nama_sekolah || "-"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => onSelectUser?.(rec)}
                        className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:focus-visible:ring-sky-400 ${
                          isSelected
                            ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-950"
                            : "border border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-400 dark:hover:bg-sky-900/60"
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>{isSelected ? "Dipilih" : "Pilih"}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selectedUserRecord && (
        <div className="space-y-4 rounded-xl border border-sky-200/80 bg-white p-4 shadow-xs motion-safe:animate-fade-in dark:border-sky-800/70 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-800">
            <div className="min-w-0 space-y-1">
              <h3 className="break-words text-xs font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-sm">
                Kemaskini Sekolah Pemilik ID: {selectedUserRecord.nama_penuh || "-"}
              </h3>
              <p className="break-all font-mono text-xs text-sky-700 tabular-nums dark:text-sky-400">
                {buildFullEmail(selectedUserRecord) || "-"} | No. KP: {maskNoKp(selectedUserRecord.no_kp)} | Kategori: {String(selectedUserRecord.jenis_id || "-").toUpperCase()}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-800 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              ID #{String(selectedUserRecord.id)}
            </span>
          </div>

          <div className="rounded-lg border border-slate-200/80 bg-slate-50/85 px-3.5 py-2.5 text-xs dark:border-slate-700/80 dark:bg-slate-800/60">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Sekolah Semasa Direkodkan:{" "}
            </span>
            <span className="break-words font-bold text-slate-900 dark:text-slate-100">
              {selectedUserRecord.nama_sekolah || "-"}
            </span>
          </div>

          {(selectedUserRecord.emel_delima || userDelimaSchoolNorm) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200/90 bg-teal-50/65 px-3.5 py-2.5 text-xs text-teal-900 dark:border-teal-800/70 dark:bg-teal-950/40 dark:text-teal-200">
              <div className="min-w-0 space-y-0.5">
                {selectedUserRecord.emel_delima && (
                  <p className="break-all font-mono font-semibold">
                    Emel DELIMa: {String(selectedUserRecord.emel_delima).toLowerCase()}
                  </p>
                )}
                {userDelimaSchoolNorm && (
                  <p className="break-words">Sekolah Rekod DELIMa: {userDelimaSchoolNorm}</p>
                )}
              </div>

              {userDelimaSchoolNorm && userDelimaSchoolNorm !== userCurrentSchoolNorm && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    onUserTargetSchoolChange?.(userDelimaSchoolNorm);
                    onAllowCreateNewSchoolChange?.(false);
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 transition-colors duration-150 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-teal-700 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-900/60"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Guna Sekolah DELIMa</span>
                </button>
              )}
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor={userTargetInputId}
              className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Nama Sekolah Baharu
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                id={userTargetInputId}
                type="text"
                list={datalistId}
                disabled={isSubmitting}
                value={userTargetSchool}
                onChange={handleUserTargetChange}
                placeholder="Taip atau pilih nama sekolah baharu daripada senarai..."
                className="min-h-[44px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-medium text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm"
              />

              {userTargetSchool && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    onUserTargetSchoolChange?.("");
                    onAllowCreateNewSchoolChange?.(false);
                  }}
                  className="min-h-[44px] shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
                >
                  Kosongkan
                </button>
              )}
            </div>

            <TargetSchoolValidationHint
              normTarget={userTargetNorm}
              isSame={isUserTargetSame}
              isOfficial={isUserTargetOfficial}
              isNew={isUserTargetNew}
              allowCreateNew={allowCreateNewSchool}
              disabled={isSubmitting}
              checkboxId={userConfirmNewId}
              onAllowCreateNewChange={onAllowCreateNewSchoolChange}
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={!canSubmitUserUpdate}
              onClick={() => onSubmitUserSchoolUpdate?.()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 dark:focus-visible:ring-offset-slate-900"
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {isSubmitting ? "Sedang Menyimpan..." : "Simpan Perubahan Sekolah Pengguna"}
              </span>
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4 rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs dark:border-slate-700/80 dark:bg-slate-900">
        <div className="flex items-start gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            <Users className="h-4 w-4" strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 sm:text-sm">
              Senarai &amp; Pemindahan Pukal Pemilik ID Mengikut Sekolah
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Pilih mana-mana sekolah (atau klik nama sekolah pada Tab 1) untuk menanda satu atau ramai pemilik ID dan memindahkan mereka ke sekolah sedia ada atau sekolah baharu.
            </p>
          </div>
        </div>

        <form
          onSubmit={handlePickerSubmit}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <label htmlFor={schoolPickerInputId} className="sr-only">
            Pilih atau taip nama sekolah untuk memaparkan pemilik ID
          </label>
          <input
            id={schoolPickerInputId}
            type="text"
            list={datalistId}
            disabled={isLoadingSchoolUsers || isSubmitting}
            value={pickerSchool}
            onChange={(event) => applyUppercaseWithCursor(event, setPickerSchool)}
            placeholder="Pilih atau taip nama sekolah untuk memaparkan pemilik ID..."
            className="min-h-[44px] w-full flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={isLoadingSchoolUsers || isSubmitting}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white dark:focus-visible:ring-sky-400"
            >
              {isLoadingSchoolUsers && (
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              )}
              <span>{isLoadingSchoolUsers ? "Memuatkan..." : "Papar Pemilik ID Sekolah"}</span>
            </button>

            {bulkUserSchoolName && (
              <button
                type="button"
                disabled={isLoadingSchoolUsers || isSubmitting}
                onClick={() => onCloseBulkSchoolView?.()}
                className="min-h-[44px] shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
              >
                Tutup Senarai
              </button>
            )}
          </div>
        </form>

        {isLoadingSchoolUsers ? (
          <SkeletonTableRows
            rows={4}
            label={`Memuatkan senarai pemilik ID bagi ${bulkUserSchoolName}...`}
            compact
          />
        ) : bulkUserSchoolName && bulkSchoolUsers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Tiada rekod pemilik ID ditemui"
            description={`Tiada rekod pemilik ID emel berdaftar di bawah ${bulkUserSchoolName}.`}
            tone="neutral"
            compact
          />
        ) : bulkUserSchoolName && bulkSchoolUsers.length > 0 ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative min-w-0 flex-1">
                <label htmlFor={bulkFilterInputId} className="sr-only">
                  Tapis ID, nama penuh, No. KP, username atau DELIMa
                </label>
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
                  aria-hidden="true"
                />
                <input
                  ref={filterInputRef}
                  id={bulkFilterInputId}
                  type="search"
                  disabled={isSubmitting}
                  value={bulkUserFilterQuery}
                  onChange={(event) => onBulkUserFilterQueryChange?.(event.target.value)}
                  placeholder="Tapis ID, nama penuh, No. KP, username atau DELIMa..."
                  className={`min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 text-base text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm ${
                    bulkUserFilterQuery ? "pr-11" : "pr-3.5"
                  }`}
                />
                {bulkUserFilterQuery && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      onBulkUserFilterQueryChange?.("");
                      filterInputRef.current?.focus();
                    }}
                    aria-label="Kosongkan tapisan pemilik ID"
                    className="absolute top-1/2 right-0 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-r-xl text-slate-400 transition-colors duration-150 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 dark:text-slate-400 dark:hover:text-slate-100 dark:focus-visible:ring-sky-400"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div>
                <label htmlFor={bulkRoleSelectId} className="sr-only">
                  Tapisan kategori pemilik ID
                </label>
                <select
                  id={bulkRoleSelectId}
                  disabled={isSubmitting}
                  value={bulkUserRoleFilter}
                  onChange={(event) => onBulkUserRoleFilterChange?.(event.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-semibold text-slate-700 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:w-auto sm:text-sm"
                >
                  <option value="all">
                    Semua ID ({formatNumber(bulkSchoolUsers.length)})
                  </option>
                  <option value="guru">Guru Sahaja</option>
                  <option value="pelajar">Pelajar Sahaja</option>
                  <option value="pindah_delima">
                    Pindah DELIMa ({formatNumber(pindahDelimaIds.length)})
                  </option>
                  <option value="sudah_maklum">Sudah Maklum</option>
                  <option value="belum_maklum">Belum Maklum</option>
                  <option value="selected">
                    Ditanda ({formatNumber(selectedCount)})
                  </option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2 rounded-lg border border-slate-200/80 bg-slate-50/85 px-3 py-2.5 text-xs dark:border-slate-700/80 dark:bg-slate-800/55 sm:flex-row sm:items-center sm:justify-between">
              <span className="shrink-0 font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                Paparan: {formatNumber(filteredBulkUsers.length)} / {formatNumber(bulkSchoolUsers.length)} ID | Ditanda: {formatNumber(selectedCount)}
              </span>

              <div className="flex w-full min-w-0 items-center gap-2 overflow-x-auto pb-0.5 snap-x snap-mandatory no-scrollbar sm:w-auto sm:flex-wrap sm:pb-0">
                <button
                  type="button"
                  disabled={isSubmitting || filteredBulkUsers.length === 0}
                  onClick={() =>
                    onSetBulkSelectionForIds?.(
                      filteredBulkUsers.map((u) => u.id),
                      true
                    )
                  }
                  className="inline-flex min-h-[44px] shrink-0 snap-start items-center justify-center whitespace-nowrap rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-700 transition-colors duration-150 hover:bg-sky-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-400 dark:hover:bg-sky-900/60 dark:focus-visible:ring-sky-400"
                >
                  Tanda Semua Ditapis
                </button>

                {pindahDelimaIds.length > 0 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => onSetBulkSelectionForIds?.(pindahDelimaIds, true)}
                    className="inline-flex min-h-[44px] shrink-0 snap-start items-center justify-center whitespace-nowrap rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 tabular-nums transition-colors duration-150 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-amber-700/80 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60"
                  >
                    Tanda Pindah DELIMa ({formatNumber(pindahDelimaIds.length)})
                  </button>
                )}

                {selectedCount > 0 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => onClearBulkSelection?.()}
                    className="inline-flex min-h-[44px] shrink-0 snap-start items-center justify-center whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
                  >
                    Nyahpilih Semua
                  </button>
                )}
              </div>
            </div>

            {filteredBulkUsers.length === 0 ? (
              <EmptyState
                icon={Search}
                title="Tiada pemilik ID sepadan"
                description="Tiada pemilik ID sepadan dengan tapisan atau kata kunci carian semasa."
                actionLabel="Set Semula Tapisan"
                actionIcon={RotateCcw}
                onAction={() => {
                  onBulkUserFilterQueryChange?.("");
                  onBulkUserRoleFilterChange?.("all");
                  filterInputRef.current?.focus();
                }}
                tone="accent"
                compact
              />
            ) : (
              <div className="custom-scrollbar max-h-[400px] overflow-auto rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-700/80">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <tr>
                      <th scope="col" className="w-12 p-1 align-middle">
                        <label
                          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors duration-150 ${
                            isSubmitting
                              ? "cursor-wait opacity-70"
                              : "cursor-pointer hover:bg-slate-200/60 dark:hover:bg-slate-700/60"
                          }`}
                        >
                          <input
                            ref={masterCheckboxRef}
                            type="checkbox"
                            checked={isAllVisibleChecked}
                            disabled={isSubmitting}
                            aria-label="Tanda atau nyahpilih semua pemilik ID yang dipaparkan"
                            onChange={(event) =>
                              onSetBulkSelectionForIds?.(
                                filteredBulkUsers.map((u) => u.id),
                                Boolean(event.target.checked)
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 accent-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:accent-sky-400 dark:focus-visible:ring-sky-400"
                          />
                        </label>
                      </th>
                      <th scope="col" className="w-16 px-3 py-2.5 font-semibold">
                        ID
                      </th>
                      <th scope="col" className="min-w-[170px] px-3 py-2.5 font-semibold">
                        Nama Penuh
                      </th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-semibold">
                        No. KP
                      </th>
                      <th scope="col" className="min-w-[170px] px-3 py-2.5 font-semibold">
                        Emel @melaka.my
                      </th>
                      <th scope="col" className="min-w-[190px] px-3 py-2.5 font-semibold">
                        Rekod DELIMa
                      </th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2.5 font-semibold">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                    {filteredBulkUsers.map((u, index) => {
                      const isChecked = selectedSet.has(u?.id);
                      const dStatus = String(u?.status_padanan_delima || "TIADA").toUpperCase();
                      const dSchool = u?.sekolah_delima ? String(u.sekolah_delima).trim() : "";

                      return (
                        <tr
                          key={u?.id ?? `bulk-user-${index}`}
                          onClick={() => {
                            if (!isSubmitting) {
                              onToggleBulkUser?.(u.id);
                            }
                          }}
                          className={
                            isChecked
                              ? "cursor-pointer bg-sky-50/70 transition-colors duration-150 dark:bg-sky-950/35"
                              : "cursor-pointer transition-colors duration-150 hover:bg-slate-50/90 dark:hover:bg-slate-800/45"
                          }
                        >
                          <td className="p-1 align-middle">
                            <label
                              onClick={(event) => event.stopPropagation()}
                              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors duration-150 ${
                                isSubmitting
                                  ? "cursor-wait opacity-70"
                                  : "cursor-pointer hover:bg-slate-200/50 dark:hover:bg-slate-700/40"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={isSubmitting}
                                aria-label={`Pilih ${u?.nama_penuh || u?.username || String(u?.id ?? "")}`}
                                onChange={(event) =>
                                  onToggleBulkUser?.(u.id, Boolean(event.target.checked))
                                }
                                className="h-4 w-4 rounded border-slate-300 accent-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:accent-sky-400 dark:focus-visible:ring-sky-400"
                              />
                            </label>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono font-bold text-slate-700 tabular-nums dark:text-slate-200">
                            #{String(u?.id ?? "-")}
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              {u?.nama_penuh || "-"}
                            </p>
                            <RoleBadge jenisId={u?.jenis_id} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-700 tabular-nums dark:text-slate-300">
                            {maskNoKp(u?.no_kp)}
                          </td>
                          <td className="break-all px-3 py-2.5 font-mono font-semibold text-sky-700 dark:text-sky-400">
                            {buildFullEmail(u) || "-"}
                          </td>
                          <td className="px-3 py-2.5">
                            {u?.emel_delima ? (
                              <>
                                <p className="break-all font-mono font-semibold text-teal-700 dark:text-teal-400">
                                  {String(u.emel_delima).toLowerCase()}
                                </p>
                                {dStatus === "PINDAH_SEKOLAH" ? (
                                  <span className="mt-0.5 inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300">
                                    {dSchool ? `Pindah: ${dSchool}` : "Pindah Sekolah"}
                                  </span>
                                ) : dSchool ? (
                                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                    {dSchool}
                                  </p>
                                ) : null}
                              </>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-500">-</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {u?.sudah_maklum ? (
                              <span className="font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                                {formatTimestamp(u?.tarikh_maklum)}
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300">
                                Belum Maklum
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {selectedCount > 0 && (
              <div className="space-y-3 rounded-xl border border-sky-300/80 bg-sky-50/55 p-4 motion-safe:animate-fade-in dark:border-sky-800/80 dark:bg-sky-950/35">
                <h4 className="text-xs font-bold tracking-tight text-sky-950 tabular-nums dark:text-sky-100 sm:text-sm">
                  Pindahkan {formatNumber(selectedCount)} Pemilik ID Terpilih ke Sekolah Baharu
                </h4>

                {singleDelimaSuggestion && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-900 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-200">
                    <span className="min-w-0 break-words">
                      Cadangan sekolah rekod DELIMa bagi ID terpilih: {singleDelimaSuggestion}
                    </span>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        onBulkUserTargetSchoolChange?.(singleDelimaSuggestion);
                        onBulkUserAllowCreateNewSchoolChange?.(false);
                      }}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 transition-colors duration-150 hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-teal-700 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-900/60"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Guna Sekolah DELIMa</span>
                    </button>
                  </div>
                )}

                <div className="space-y-2">
                  <label
                    htmlFor={bulkTargetInputId}
                    className="block text-xs font-semibold text-slate-800 dark:text-slate-200"
                  >
                    Sekolah Destinasi (Pilih Sedia Ada atau Masukkan Nama Sekolah Baharu)
                  </label>
                  <input
                    id={bulkTargetInputId}
                    type="text"
                    list={datalistId}
                    disabled={isSubmitting}
                    value={bulkUserTargetSchool}
                    onChange={handleBulkTargetChange}
                    placeholder="Pilih daripada senarai rasmi atau taip nama sekolah baharu..."
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base font-medium text-slate-900 placeholder:text-slate-400 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm"
                  />

                  <TargetSchoolValidationHint
                    normTarget={bulkTargetNorm}
                    isSame={isBulkTargetSame}
                    isOfficial={isBulkTargetOfficial}
                    isNew={isBulkTargetNew}
                    allowCreateNew={bulkUserAllowCreateNewSchool}
                    disabled={isSubmitting}
                    checkboxId={bulkConfirmNewId}
                    onAllowCreateNewChange={onBulkUserAllowCreateNewSchoolChange}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!canSubmitBulkTransfer}
                    onClick={() => onSubmitBulkTransfer?.()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-1 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500 dark:focus-visible:ring-offset-slate-900"
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span className="tabular-nums">
                      {isSubmitting
                        ? "Sedang Memindahkan..."
                        : `Pindahkan ${formatNumber(selectedCount)} Pemilik ID Terpilih`}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default SchoolUserTransferTab;