import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  RefreshCw,
  Search,
  Users,
  X
} from "lucide-react";
import { filterMatchingSchools, formatNumber } from "../lib/formatters";
import { SkeletonStat } from "./Skeleton";

function toSafeCount(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return num;
}



export function StatsSection({
  schools = [],
  selectedSchool = "",
  onSelectSchool,
  stats = null,
  isLoading = false,
  isRefreshing = false,
  onRefresh,
  isAdmin = false,
  onOpenDrilldown
}) {
  const [inputValue, setInputValue] = useState(selectedSchool || "");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [showAllOnOpen, setShowAllOnOpen] = useState(false);

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const listboxRef = useRef(null);

  const headingId = useId();
  const inputId = useId();
  const listboxId = useId();

  useEffect(() => {
    setInputValue(selectedSchool || "");
  }, [selectedSchool]);

  const schoolsSet = useMemo(() => new Set(schools), [schools]);

  const matches = useMemo(() => {
    const query = showAllOnOpen ? "" : inputValue;
    return filterMatchingSchools(schools, query);
  }, [schools, inputValue, showAllOnOpen]);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }
    function handleOutsidePointer(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setActiveIndex(-1);
        setShowAllOnOpen(false);
        setInputValue(selectedSchool || "");
      }
    }
    document.addEventListener("mousedown", handleOutsidePointer);
    return () => {
      document.removeEventListener("mousedown", handleOutsidePointer);
    };
  }, [isOpen, selectedSchool]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !listboxRef.current) {
      return;
    }
    const targetEl = listboxRef.current.querySelector(`[data-option-index="${activeIndex}"]`);
    if (targetEl && typeof targetEl.scrollIntoView === "function") {
      targetEl.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, activeIndex]);

  function openDropdown() {
    const trimmedUpper = inputValue.trim().toUpperCase();
    setShowAllOnOpen(Boolean(selectedSchool) && trimmedUpper === selectedSchool);
    setIsOpen(true);
    setActiveIndex(-1);
  }

  function handleSelectSchool(schoolValue) {
    const normalized = schoolValue && schoolsSet.has(schoolValue) ? schoolValue : "";
    setInputValue(normalized);
    setIsOpen(false);
    setActiveIndex(-1);
    setShowAllOnOpen(false);
    onSelectSchool?.(normalized);
  }

  function handleInputChange(event) {
    const el = event.target;
    const rawVal = el.value;
    const selStart = el.selectionStart;
    const selEnd = el.selectionEnd;
    const upperVal = rawVal.toUpperCase();

    setShowAllOnOpen(false);
    setInputValue(upperVal);
    setIsOpen(true);
    setActiveIndex(-1);

    if (rawVal !== upperVal && typeof selStart === "number" && typeof selEnd === "number") {
      window.requestAnimationFrame(() => {
        if (inputRef.current && document.activeElement === inputRef.current) {
          inputRef.current.setSelectionRange(selStart, selEnd);
        }
      });
    }

    const trimmedUpper = upperVal.trim();
    if (!trimmedUpper && selectedSchool !== "") {
      onSelectSchool?.("");
    } else if (schoolsSet.has(trimmedUpper) && selectedSchool !== trimmedUpper) {
      onSelectSchool?.(trimmedUpper);
    }
  }

  function handleInputBlur(event) {
    if (containerRef.current && containerRef.current.contains(event.relatedTarget)) {
      return;
    }
    setIsOpen(false);
    setActiveIndex(-1);
    setShowAllOnOpen(false);
    setInputValue(selectedSchool || "");
  }

  function handleInputKeyDown(event) {
    const totalOptions = matches.length + 1;

    if (!isOpen) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        openDropdown();
        setActiveIndex(0);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1 >= totalOptions ? 0 : prev + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 < 0 ? totalOptions - 1 : prev - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (activeIndex === 0) {
        handleSelectSchool("");
      } else if (activeIndex > 0 && matches[activeIndex - 1]) {
        handleSelectSchool(matches[activeIndex - 1]);
      } else {
        const typedUpper = inputValue.trim().toUpperCase();
        if (!typedUpper) {
          handleSelectSchool("");
        } else if (schoolsSet.has(typedUpper)) {
          handleSelectSchool(typedUpper);
        } else if (matches.length === 1) {
          handleSelectSchool(matches[0]);
        }
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
      setShowAllOnOpen(false);
      setInputValue(selectedSchool || "");
    }
  }

  function handleClearScope() {
    setInputValue("");
    setShowAllOnOpen(false);
    setActiveIndex(-1);
    if (selectedSchool) {
      onSelectSchool?.("");
    }
    inputRef.current?.focus();
  }

  function handleDrilldownKeyDown(event, targetStatus) {
    if (!isAdmin) {
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpenDrilldown?.(targetStatus);
    }
  }

  const totalPengguna = toSafeCount(stats?.total_pengguna);
  const totalSudah = toSafeCount(stats?.total_sudah_maklum);
  const totalBelum = toSafeCount(stats?.total_belum_maklum);
  const totalSekolah = toSafeCount(stats?.total_sekolah);
  const totalGuru = toSafeCount(stats?.total_guru);
  const guruSudah = toSafeCount(stats?.guru_sudah_maklum);
  const totalPelajar = toSafeCount(stats?.total_pelajar);
  const pelajarSudah = toSafeCount(stats?.pelajar_sudah_maklum);

  const percentage = totalPengguna > 0
    ? Math.min(100, Math.max(0, (totalSudah / totalPengguna) * 100))
    : 0;
  const percentageFixed = Number(percentage.toFixed(1));
  const showSkeleton = Boolean(isLoading && !stats);
  const isBusy = Boolean(isLoading || isRefreshing);

  const placeholderText = schools.length > 0
    ? `Semua Sekolah Negeri Melaka (${formatNumber(schools.length)})`
    : "Semua Sekolah Negeri Melaka";

  const sudahCardInteractiveProps = isAdmin
    ? {
        role: "button",
        tabIndex: 0,
        "aria-label": `Sudah Maklum: ${formatNumber(totalSudah)}. Klik untuk senarai sekolah terlibat`,
        onClick: () => onOpenDrilldown?.(true),
        onKeyDown: (event) => handleDrilldownKeyDown(event, true)
      }
    : {};

  const belumCardInteractiveProps = isAdmin
    ? {
        role: "button",
        tabIndex: 0,
        "aria-label": `Belum Maklum: ${formatNumber(totalBelum)}. Klik untuk senarai sekolah terlibat`,
        onClick: () => onOpenDrilldown?.(false),
        onKeyDown: (event) => handleDrilldownKeyDown(event, false)
      }
    : {};

  return (
    <section
      aria-labelledby={headingId}
      className="@container rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-colors duration-150 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-col gap-3.5 border-b border-slate-200/80 px-5 py-4 dark:border-slate-800 sm:px-6 @4xl:flex-row @4xl:items-end @4xl:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400">
            Statistik Langsung
          </p>
          <h2
            id={headingId}
            className="mt-0.5 text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-lg"
          >
            Ringkasan Status Pengesahan
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
            Statistik agregat pengesahan makluman emel mengikut keseluruhan negeri atau sekolah.
          </p>
        </div>

        <div className="flex flex-col gap-2 @md:flex-row @md:items-center">
          <div ref={containerRef} className="relative w-full min-w-0 @md:flex-1 @4xl:w-80 @4xl:flex-none">
            <label htmlFor={inputId} className="sr-only">
              Carian dan Tapisan Skop Statistik Sekolah
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              id={inputId}
              type="text"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={isOpen}
              aria-controls={listboxId}
              aria-activedescendant={
                isOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
              }
              autoComplete="off"
              value={inputValue}
              onFocus={openDropdown}
              onClick={openDropdown}
              onChange={handleInputChange}
              onBlur={handleInputBlur}
              onKeyDown={handleInputKeyDown}
              placeholder={placeholderText}
              className={`scope-combobox-input min-h-[44px] w-full rounded-xl border border-slate-300 bg-white py-2 pl-10 text-base text-slate-900 placeholder:text-slate-500 transition-colors duration-150 focus:border-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-700/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:border-sky-400 dark:focus:ring-sky-400/25 sm:text-sm ${
                inputValue || selectedSchool ? "pr-11" : "pr-3.5"
              }`}
            />
            {(inputValue || selectedSchool) && (
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={handleClearScope}
                aria-label="Kosongkan tapisan sekolah"
                className="absolute top-1/2 right-0 flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-r-xl text-slate-400 transition-colors duration-150 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 dark:text-slate-400 dark:hover:text-slate-100 dark:focus-visible:ring-sky-400"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {isOpen && (
              <div
                ref={listboxRef}
                id={listboxId}
                role="listbox"
                aria-label="Senarai Sekolah Negeri Melaka"
                className="custom-scrollbar absolute right-0 left-0 z-30 mt-1.5 max-h-[min(16rem,45dvh)] overflow-y-auto overscroll-contain rounded-xl border border-slate-200/90 bg-white shadow-lg motion-safe:animate-fade-in dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="sticky top-0 z-10 border-b border-slate-200/80 bg-slate-50 px-3.5 py-2 text-[11px] font-semibold text-slate-600 tabular-nums dark:border-slate-800 dark:bg-slate-800/95 dark:text-slate-300">
                  {matches.length > 0
                    ? `Paparan: ${formatNumber(matches.length)} daripada ${formatNumber(schools.length)} sekolah`
                    : "Tiada sekolah sepadan ditemui"}
                </div>

                <button
                  id={`${listboxId}-opt-0`}
                  type="button"
                  role="option"
                  data-option-index={0}
                  aria-selected={selectedSchool === ""}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => handleSelectSchool("")}
                  className={`flex min-h-[44px] w-full items-center border-b border-slate-200/70 px-3.5 py-2.5 text-left text-xs font-semibold transition-colors duration-150 focus:outline-none tabular-nums dark:border-slate-800 sm:text-sm ${
                    activeIndex === 0
                      ? "bg-sky-50 text-sky-900 dark:bg-sky-950/70 dark:text-sky-200"
                      : "text-sky-700 hover:bg-sky-50 dark:text-sky-400 dark:hover:bg-sky-950/50"
                  }`}
                >
                  {placeholderText}
                </button>

                {matches.map((schoolName, index) => {
                  const optionIndex = index + 1;
                  const isActive = activeIndex === optionIndex;
                  const isSelected = selectedSchool === schoolName;
                  return (
                    <button
                      key={schoolName}
                      id={`${listboxId}-opt-${optionIndex}`}
                      type="button"
                      role="option"
                      data-option-index={optionIndex}
                      aria-selected={isSelected}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleSelectSchool(schoolName)}
                      className={`flex min-h-[44px] w-full items-center px-3.5 py-2.5 text-left text-xs transition-colors duration-150 focus:outline-none sm:text-sm ${
                        isActive
                          ? "bg-sky-50 font-semibold text-sky-900 dark:bg-sky-950/70 dark:text-sky-200"
                          : isSelected
                            ? "bg-slate-50 font-semibold text-sky-700 hover:bg-sky-50 dark:bg-slate-800/70 dark:text-sky-400 dark:hover:bg-sky-950/50"
                            : "font-medium text-slate-800 hover:bg-sky-50 hover:text-sky-900 dark:text-slate-200 dark:hover:bg-sky-950/50 dark:hover:text-sky-200"
                      }`}
                    >
                      {schoolName}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRefresh?.()}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 motion-safe:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isBusy ? "motion-safe:animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Segar Semula</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-b-2xl bg-slate-200/80 dark:bg-slate-800 @sm:grid-cols-2 @4xl:grid-cols-4">
        <div className="min-w-0 bg-white p-4 dark:bg-slate-900 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Jumlah Akaun Emel
            </p>
            <Building2 className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          </div>
          {showSkeleton ? (
            <div className="mt-2">
              <SkeletonStat valueClassName="h-7 w-24" metaClassName="h-3.5 w-20" />
            </div>
          ) : (
            <>
              <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-slate-100">
                {formatNumber(totalPengguna)}
              </p>
              <p className="mt-1 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                Sekolah:{" "}
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {formatNumber(totalSekolah)}
                </span>
              </p>
            </>
          )}
        </div>

        <div
          {...sudahCardInteractiveProps}
          className={`min-w-0 bg-emerald-50/45 p-4 transition-colors duration-150 dark:bg-emerald-950/25 sm:p-5 ${
            isAdmin
              ? "cursor-pointer hover:bg-emerald-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 motion-safe:active:scale-[0.99] dark:hover:bg-emerald-950/50 dark:focus-visible:ring-emerald-400"
              : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
              Sudah Maklum
            </p>
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
          </div>
          {showSkeleton ? (
            <div className="mt-2">
              <SkeletonStat valueClassName="h-7 w-24" showBar />
            </div>
          ) : (
            <>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <p className="text-2xl font-bold tracking-tight text-emerald-700 tabular-nums dark:text-emerald-300">
                  {formatNumber(totalSudah)}
                </p>
                <span className="text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-300">
                  {percentage.toFixed(1)}%
                </span>
              </div>
              <progress
                max={100}
                value={percentageFixed}
                aria-label="Peratus pengesahan makluman"
                className="progress-track progress-track-emerald mt-2.5 block h-2 w-full overflow-hidden rounded-full bg-emerald-100/90 dark:bg-emerald-950/70"
              />
              {isAdmin && (
                <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200">
                  <span>Klik untuk senarai sekolah terlibat</span>
                  <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </p>
              )}
            </>
          )}
        </div>

        <div
          {...belumCardInteractiveProps}
          className={`min-w-0 bg-amber-50/45 p-4 transition-colors duration-150 dark:bg-amber-950/25 sm:p-5 ${
            isAdmin
              ? "cursor-pointer hover:bg-amber-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-600 motion-safe:active:scale-[0.99] dark:hover:bg-amber-950/50 dark:focus-visible:ring-amber-400"
              : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
              Belum Maklum
            </p>
            <Clock className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </div>
          {showSkeleton ? (
            <div className="mt-2">
              <SkeletonStat valueClassName="h-7 w-24" metaClassName="h-3.5 w-28" />
            </div>
          ) : (
            <>
              <p className="mt-1.5 text-2xl font-bold tracking-tight text-amber-700 tabular-nums dark:text-amber-300">
                {formatNumber(totalBelum)}
              </p>
              <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-200/85">
                Menunggu semakan pengguna
              </p>
              {isAdmin && (
                <p className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  <span>Klik untuk senarai sekolah terlibat</span>
                  <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </p>
              )}
            </>
          )}
        </div>

        <div className="min-w-0 bg-white p-4 dark:bg-slate-900 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Pecahan Kategori
            </p>
            <Users className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          </div>
          {showSkeleton ? (
            <div className="mt-2">
              <SkeletonStat valueClassName="h-4 w-32" metaClassName="h-4 w-28" />
            </div>
          ) : (
            <div className="mt-2.5 space-y-1.5">
              <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-slate-700 tabular-nums dark:text-slate-200">
                <span className="font-semibold text-indigo-700 dark:text-indigo-300">Guru</span>
                <span>
                  <strong className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatNumber(guruSudah)}
                  </strong>
                  {" / "}
                  {formatNumber(totalGuru)} maklum
                </span>
              </p>
              <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-slate-700 tabular-nums dark:text-slate-200">
                <span className="font-semibold text-sky-700 dark:text-sky-400">Pelajar</span>
                <span>
                  <strong className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatNumber(pelajarSudah)}
                  </strong>
                  {" / "}
                  {formatNumber(totalPelajar)} maklum
                </span>
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default StatsSection;