'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import * as Dialog from '@radix-ui/react-dialog';

interface PhotoLightboxProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  photos: string[];
  initialIndex: number;
  title: string;
}

export default function PhotoLightbox({
  open,
  onOpenChange,
  photos,
  initialIndex,
  title,
}: PhotoLightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    if (open) {
      setIndex(Math.min(Math.max(0, initialIndex), Math.max(0, photos.length - 1)));
      setZoomed(false);
    }
  }, [open, initialIndex, photos.length]);

  useEffect(() => {
    if (!open || photos.length <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setZoomed(false);
        setIndex((prev) => (prev + 1) % photos.length);
      } else if (e.key === 'ArrowLeft') {
        setZoomed(false);
        setIndex((prev) => (prev - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, photos.length]);

  if (photos.length === 0) return null;

  const currentPhoto = photos[index] || photos[0];

  const goPrev = () => {
    setZoomed(false);
    setIndex((prev) => (prev - 1 + photos.length) % photos.length);
  };

  const goNext = () => {
    setZoomed(false);
    setIndex((prev) => (prev + 1) % photos.length);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm animate-fade-in" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col justify-between p-3 sm:p-6 text-white focus:outline-none animate-fade-in"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <Dialog.Title className="font-display text-lg sm:text-xl font-normal truncate">
                {title}
              </Dialog.Title>
              <span className="text-xs uppercase tracking-[0.16em] text-neutral-300">
                Photo {index + 1} of {photos.length} · {zoomed ? '2× Zoom' : 'Tap photo to zoom'}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="min-h-[44px] px-3.5 border border-neutral-600 text-xs uppercase tracking-wider font-medium text-white hover:bg-white/10 transition-colors"
              >
                {zoomed ? 'Reset Zoom' : 'Zoom 2×'}
              </button>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close photo zoom"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center border border-neutral-600 text-white hover:bg-white/10 transition-colors"
                >
                  ✕
                </button>
              </Dialog.Close>
            </div>
          </div>

          {/* Main Image Stage */}
          <div className="relative flex-1 flex items-center justify-center my-3 overflow-auto">
            {photos.length > 1 && (
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous photo"
                className="absolute left-1 sm:left-3 z-10 min-w-[44px] min-h-[44px] rounded-full bg-black/60 border border-white/25 text-white hover:bg-white hover:text-ink flex items-center justify-center transition-colors"
              >
                ←
              </button>
            )}

            <button
              type="button"
              onClick={() => setZoomed((z) => !z)}
              aria-label={zoomed ? 'Zoom out photo' : 'Zoom in photo'}
              className={`relative overflow-hidden transition-transform duration-500 ease-luxury ${
                zoomed
                  ? 'w-[min(140vw,1100px)] h-[min(140vw,1100px)] cursor-zoom-out'
                  : 'w-[min(92vw,720px)] h-[min(70dvh,720px)] cursor-zoom-in'
              }`}
            >
              <Image
                src={currentPhoto}
                alt={`${title} enlarged view ${index + 1}`}
                fill
                sizes="100vw"
                className="object-contain"
                priority
              />
            </button>

            {photos.length > 1 && (
              <button
                type="button"
                onClick={goNext}
                aria-label="Next photo"
                className="absolute right-1 sm:right-3 z-10 min-w-[44px] min-h-[44px] rounded-full bg-black/60 border border-white/25 text-white hover:bg-white hover:text-ink flex items-center justify-center transition-colors"
              >
                →
              </button>
            )}
          </div>

          {/* Thumbnails */}
          {photos.length > 1 && (
            <div className="flex justify-center gap-2 overflow-x-auto pb-1 shrink-0">
              {photos.map((photo, idx) => (
                <button
                  key={`${photo}-lb-${idx}`}
                  type="button"
                  onClick={() => {
                    setZoomed(false);
                    setIndex(idx);
                  }}
                  aria-label={`Inspect photo ${idx + 1}`}
                  className={`relative w-14 h-14 sm:w-16 sm:h-16 shrink-0 border overflow-hidden transition-all ${
                    index === idx
                      ? 'border-white ring-1 ring-white opacity-100'
                      : 'border-white/25 opacity-60 hover:opacity-100'
                  }`}
                >
                  <Image src={photo} alt="" fill sizes="64px" className="object-cover" />
                </button>
              ))}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
