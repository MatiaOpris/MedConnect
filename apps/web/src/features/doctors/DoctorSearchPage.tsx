import { useState, useDeferredValue } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { Search, MapPin, Stethoscope, RotateCcw, SearchX, Loader2 } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ErrorMessage } from '@/components/ui/error-message';
import { DoctorCard } from './components/DoctorCard';
import type { DoctorSearchSort } from '@medconnect/shared';
import { consultationLabels, searchDoctors, getSpecialties, type ConsultationTypeValue } from './doctorProfileApi';

const POPULAR_CITIES = ['București', 'Cluj-Napoca', 'Iași', 'Timișoara'];

export function DoctorSearchPage() {
  const [searchParams] = useSearchParams();
  const [queryInput, setQueryInput] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState(() => searchParams.get('specialtyId') ?? '');
  const [cityInput, setCityInput] = useState('');
  const [consultationType, setConsultationType] = useState<ConsultationTypeValue | ''>('');
  const [sort, setSort] = useState<DoctorSearchSort>('name_asc');
  const [page, setPage] = useState(1);

  const deferredQuery = useDeferredValue(queryInput);
  const deferredCity = useDeferredValue(cityInput);

  // Fetch specialties for dropdown filter
  const { data: specialties = [], isError: isSpecialtiesError } = useQuery({
    queryKey: ['specialties'],
    queryFn: getSpecialties,
    staleTime: 5 * 60 * 1000,
  });

  // Fetch filtered doctors
  const {
    data: searchResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['doctors-search', deferredQuery, selectedSpecialty, deferredCity, consultationType, sort, page],
    queryFn: () =>
      searchDoctors({
        query: deferredQuery || undefined,
        specialtyId: selectedSpecialty || undefined,
        city: deferredCity || undefined,
        consultationType: consultationType || undefined,
        sort,
        page,
      }),
    placeholderData: keepPreviousData,
  });

  const doctors = searchResponse?.data ?? [];
  const totalCount = searchResponse?.meta?.total ?? doctors.length;
  const totalPages = searchResponse?.meta?.totalPages ?? 1;
  const hasActiveFilters = Boolean(queryInput || selectedSpecialty || cityInput || consultationType);

  const handleResetFilters = () => {
    setQueryInput('');
    setSelectedSpecialty('');
    setCityInput('');
    setConsultationType('');
    setPage(1);
  };

  return (
    <div className="py-8 sm:py-10 space-y-8 max-w-5xl mx-auto">
      {/* Page Header */}
      <div className="space-y-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
          Căutare Medici Specialiști
        </h1>
        <p className="text-muted-foreground text-base sm:text-lg">
          Găsește medicul potrivit, alege specialitatea și orașul, sau caută direct după nume.
        </p>
      </div>

      {/* Filter Controls Card */}
      <Card className="border shadow-sm">
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Search by doctor name */}
            <div>
              <label htmlFor="search-name" className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                Nume medic sau clinică
              </label>
              <Input
                id="search-name"
                type="text"
                value={queryInput}
                onChange={(e) => {
                  setQueryInput(e.target.value);
                  setPage(1);
                }}
                placeholder="ex: Andrei Popescu sau CardioMed"
                leftIcon={<Search className="h-4 w-4" />}
                aria-label="Căutare după nume sau clinică"
              />
            </div>

            {/* Specialty dropdown filter */}
            <div>
              <label htmlFor="search-specialty" className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                Specialitate
              </label>
              <div className="relative">
                <select
                  id="search-specialty"
                  value={selectedSpecialty}
                  onChange={(e) => {
                    setSelectedSpecialty(e.target.value);
                    setPage(1);
                  }}
                  className="w-full h-10 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer"
                  aria-label="Filtru după specialitate"
                >
                  <option value="">Toate specialitățile</option>
                  {specialties.map((spec) => (
                    <option key={spec.id} value={spec.id}>
                      {spec.name}
                    </option>
                  ))}
                </select>
                {isSpecialtiesError && (
                  <p className="text-xs text-amber-600 dark:text-amber-300 mt-1">Specialitățile nu au putut fi încărcate dinamic.</p>
                )}
              </div>
            </div>

            {/* City filter */}
            <div>
              <label htmlFor="search-city" className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                Oraș
              </label>
              <Input
                id="search-city"
                type="text"
                value={cityInput}
                onChange={(e) => {
                  setCityInput(e.target.value);
                  setPage(1);
                }}
                placeholder="ex: București, Cluj-Napoca..."
                leftIcon={<MapPin className="h-4 w-4" />}
                aria-label="Filtru după oraș"
              />
            </div>

            {/* Consultation type filter */}
            <div>
              <label htmlFor="search-consultation-type" className="block text-xs font-semibold text-foreground uppercase tracking-wider mb-1.5">
                Tip consultație
              </label>
              <select
                id="search-consultation-type"
                value={consultationType}
                onChange={(e) => {
                  setConsultationType(e.target.value as ConsultationTypeValue | '');
                  setPage(1);
                }}
                className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition-all cursor-pointer"
                aria-label="Filtru după tip consultație"
              >
                <option value="">Toate tipurile</option>
                <option value="ONLINE">{consultationLabels.ONLINE}</option>
                <option value="IN_PERSON">{consultationLabels.IN_PERSON}</option>
              </select>
            </div>
          </div>

          {/* Quick city tags & Reset action */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t text-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted-foreground mr-1">Orașe populare:</span>
              {POPULAR_CITIES.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => {
                    setCityInput(cityInput.toLowerCase() === city.toLowerCase() ? '' : city);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                    cityInput.toLowerCase() === city.toLowerCase()
                      ? 'bg-primary text-primary-foreground border-primary font-medium'
                      : 'bg-muted/50 text-foreground hover:bg-muted border-border'
                  }`}
                >
                  {city}
                </button>
              ))}
            </div>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleResetFilters}
                className="gap-1.5 text-xs text-muted-foreground hover:text-foreground h-8"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Resetează filtrele
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results Header */}
      <div className="flex items-center justify-between text-sm text-muted-foreground px-1">
        <div className="flex items-center gap-2">
          <Stethoscope className="h-4 w-4 text-primary" />
          {isLoading ? (
            <span>Se caută medici...</span>
          ) : (
            <span>
              {totalCount === 0
                ? 'Niciun medic găsit'
                : totalCount === 1
                ? '1 medic disponibil'
                : `${totalCount} medici disponibili`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-4">
          {isFetching && !isLoading && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Actualizare rezultate...
            </span>
          )}
          <div className="flex items-center gap-2">
            <label htmlFor="search-sort" className="text-xs font-semibold text-foreground uppercase tracking-wider">
              Sortare
            </label>
            <select
              id="search-sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as DoctorSearchSort);
                setPage(1);
              }}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="name_asc">Nume A–Z</option>
              <option value="name_desc">Nume Z–A</option>
            </select>
          </div>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div role="status" aria-label="Se încarcă rezultatele" className="space-y-4">
          <p className="sr-only">Se încarcă lista de medici...</p>
          {[1, 2, 3].map((n) => (
            <Card key={n} className="animate-pulse">
              <CardContent className="p-6">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 rounded-full bg-muted shrink-0" />
                  <div className="space-y-2 flex-1">
                    <div className="h-5 w-48 bg-muted rounded" />
                    <div className="h-4 w-32 bg-muted rounded" />
                    <div className="h-4 w-64 bg-muted rounded" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Error State */}
      {isError && !isLoading && (
        <Card className="border-red-200 dark:border-red-500/40 bg-red-50/50 dark:bg-red-500/15">
          <CardContent className="p-6 space-y-3 text-center sm:text-left">
            <h3 className="font-semibold text-red-800 dark:text-red-300">Eroare la căutarea medicilor</h3>
            <ErrorMessage>
              Nu am putut prelua lista de medici. Verificați conexiunea la rețea și încercați din nou.
            </ErrorMessage>
            <Button variant="outline" size="sm" onClick={() => refetch()} className="mt-2">
              Reîncearcă
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Empty State (Fără rezultate) */}
      {!isLoading && !isError && doctors.length === 0 && (
        <Card className="text-center py-12 px-6 border-dashed">
          <CardContent className="space-y-4 max-w-md mx-auto">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <SearchX className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-bold text-foreground">Nu am găsit niciun medic</h3>
              <p className="text-sm text-muted-foreground">
                Nu există medici aprobați care să corespundă criteriilor selectate. Încearcă să elimini din filtre sau să cauți alt termen.
              </p>
            </div>
            {hasActiveFilters && (
              <Button onClick={handleResetFilters} variant="outline" className="gap-2">
                <RotateCcw className="h-4 w-4" />
                Resetează toate filtrele
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Success State with Doctor Cards */}
      {!isLoading && !isError && doctors.length > 0 && (
        <div className="space-y-4" role="feed" aria-label="Lista medici">
          {doctors.map((doctor) => (
            <DoctorCard key={doctor.id} doctor={doctor} />
          ))}
        </div>
      )}

      {/* Pagination */}
      {!isError && totalPages > 1 && (
        <nav aria-label="Paginare rezultate" className="flex items-center justify-center gap-4">
          <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
            Anterior
          </Button>
          <span className="text-sm text-muted-foreground">
            Pagina {page} din {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
          >
            Următor
          </Button>
        </nav>
      )}
    </div>
  );
}
