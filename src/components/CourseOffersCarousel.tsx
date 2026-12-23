import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Briefcase, ChevronLeft, ChevronRight, ImageIcon } from "lucide-react";
import { getOffers } from "../services/api/offers";
import { StudentOffer, toStudentOffer } from "../pages/offers/types";
import OfferDetailModal from "../pages/offers/OfferDetailModal";

interface CourseOffersCarouselProps {
  courseId: string;
}

const getInitials = (name: string) =>
  name
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .join("")
    .substring(0, 2)
    .toUpperCase();

/**
 * Carousel of the active offers attached to a course, shown on the public course profile page.
 * Renders nothing while loading, on error, or when the course has no active offers.
 */
export default function CourseOffersCarousel({ courseId }: CourseOffersCarouselProps) {
  const navigate = useNavigate();
  const [offers, setOffers] = useState<StudentOffer[]>([]);
  const [selectedOffer, setSelectedOffer] = useState<StudentOffer | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    // GET /offers is public and returns only active offers on published courses;
    // it has no course filter, so narrow to this course here.
    getOffers()
      .then((data) => {
        if (cancelled) return;
        setOffers(data.filter((offer) => offer.course?.id === courseId).map(toStudentOffer));
      })
      .catch((err) => {
        console.warn("Failed to load course offers:", err);
        if (!cancelled) setOffers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  const updateScrollState = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    setCanScrollPrev(track.scrollLeft > 4);
    setCanScrollNext(track.scrollLeft + track.clientWidth < track.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener("resize", updateScrollState);
    return () => window.removeEventListener("resize", updateScrollState);
  }, [offers, updateScrollState]);

  const scrollBy = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const card = track.querySelector<HTMLElement>("[data-offer-card]");
    const step = card ? card.offsetWidth + 16 : track.clientWidth * 0.8;
    track.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  if (offers.length === 0) return null;

  return (
    <div className="bg-white rounded-xl shadow-sm p-6">
      <div className="flex items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-2">
          <Briefcase className="size-5 text-purple-600" />
          <h2 className="text-xl font-bold text-gray-900">Offers for Graduates</h2>
        </div>
        {offers.length > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              disabled={!canScrollPrev}
              aria-label="Previous offers"
              className="flex size-9 items-center justify-center rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:pointer-events-none"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              disabled={!canScrollNext}
              aria-label="Next offers"
              className="flex size-9 items-center justify-center rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:pointer-events-none"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        )}
      </div>
      <p className="text-sm text-gray-600 mb-4">
        Pass this course to apply for these opportunities from our partners.
      </p>

      <div
        ref={trackRef}
        onScroll={updateScrollState}
        className="flex gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {offers.map((offer) => (
          <button
            key={offer.id}
            type="button"
            data-offer-card
            onClick={() => setSelectedOffer(offer)}
            className="snap-start flex-shrink-0 w-[85%] sm:w-[calc(50%-0.5rem)] text-left flex flex-col rounded-xl border border-gray-200 overflow-hidden hover:shadow-md transition-shadow focus:outline-none focus:ring-2 focus:ring-purple-400"
          >
            <div className="relative h-36 w-full bg-gray-100">
              {offer.imageUrl ? (
                <img
                  src={offer.imageUrl}
                  alt={offer.title}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <ImageIcon className="size-10 text-gray-300" />
                </div>
              )}
            </div>
            <div className="flex-1 flex flex-col p-4 gap-3">
              <div className="flex items-center gap-x-2">
                {offer.partnerLogoUrl ? (
                  <img
                    src={offer.partnerLogoUrl}
                    alt=""
                    className="size-8 flex-shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex size-8 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-purple-500 to-indigo-500 text-xs font-bold text-white">
                    {getInitials(offer.partnerName || offer.title)}
                  </div>
                )}
                {offer.partnerName && (
                  <span className="text-xs font-bold text-purple-600 uppercase tracking-wider truncate">
                    {offer.partnerName}
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-gray-900 line-clamp-2">{offer.title}</h3>
              {offer.description && (
                <p className="text-sm text-gray-600 line-clamp-2">{offer.description}</p>
              )}
              <span className="mt-auto inline-flex items-center gap-x-1.5 text-sm font-semibold text-purple-600">
                View Details
                <ArrowRight className="size-4" />
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* Applying happens on the offers page, which tracks the student's applications. */}
      <OfferDetailModal
        isOpen={selectedOffer !== null}
        onClose={() => setSelectedOffer(null)}
        offer={selectedOffer}
        hasApplied={false}
        canWithdraw={false}
        isBusy={false}
        onApply={() => navigate("/offers/explore")}
        onWithdraw={() => {}}
      />
    </div>
  );
}
