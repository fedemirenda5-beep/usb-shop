"use client";

import Link from "next/link";
import { BuyerNav, BuyerWelcome, useBuyer } from './BuyerSession';
import { useEffect, useState, type ReactNode } from "react";

type NavItem = {
  label: string;
  href: string;
};

type NavbarProps = {
  cartCount?: number;
  cartTotal?: number;
  onCartClick?: () => void;
  navItems?: NavItem[];
  showTrust?: boolean;
  children?: ReactNode;
};

type CampaignTheme =
  | "worldcup"
  | "fathersday"
  | "childrensday"
  | "mothersday"
  | "christmas";

type CampaignBanner = {
  variant: "standard" | "worldcup";
  theme: CampaignTheme;
  eyebrow: string;
  title?: string;
  message: string;
  meta: string;
  ctaLabel: string;
  href: string;
};

const getNthWeekdayOfMonth = (
  year: number,
  monthIndex: number,
  weekday: number,
  occurrence: number
) => {
  const firstDay = new Date(year, monthIndex, 1);
  const offset = (weekday - firstDay.getDay() + 7) % 7;
  return new Date(year, monthIndex, 1 + offset + (occurrence - 1) * 7);
};

const getAnnualCampaignBanner = (now: Date): CampaignBanner | null => {
  const year = now.getFullYear();
  const currentTime = now.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const campaignLeadDays = 7;
  const withinWindow = (target: Date, daysBefore: number, daysAfter: number) => {
    const deltaDays = Math.floor((currentTime - target.getTime()) / dayMs);
    return deltaDays >= -daysBefore && deltaDays <= daysAfter;
  };

  const worldCupStart = new Date(2026, 5, 11);
  const worldCupEnd = new Date(2026, 6, 19);
  if (
    currentTime >= worldCupStart.getTime() - campaignLeadDays * dayMs &&
    currentTime <= worldCupEnd.getTime()
  ) {
    return {
      variant: "worldcup",
      theme: "worldcup",
      eyebrow: "Modo Mundial",
      title: "Vamos Argentina",
      message:
        "Tecnologia, regalos y oportunidades para vivir cada partido con toda la energia argentina.",
      meta: "Seleccion tematica y oportunidades por tiempo limitado",
      ctaLabel: "Ver destacados",
      href: "#catalogo",
    };
  }

  const fathersDay = getNthWeekdayOfMonth(year, 5, 0, 3);
  if (withinWindow(fathersDay, campaignLeadDays, 2)) {
    return {
      variant: "standard",
      theme: "fathersday",
      eyebrow: "Dia del Padre",
      title: "Regalos para papa",
      message:
        "Ideas utiles, cancheras y listas para elegir rapido un regalo con personalidad.",
      meta: "Especial para papa",
      ctaLabel: "Explorar regalos",
      href: "#catalogo",
    };
  }

  const childrensDay = getNthWeekdayOfMonth(year, 7, 0, 3);
  if (withinWindow(childrensDay, campaignLeadDays, 2)) {
    return {
      variant: "standard",
      theme: "childrensday",
      eyebrow: "Feliz dia del niño!",
      title: "Regala tecnologia, regala diversion",
      message: "",
      meta: "",
      ctaLabel: "Ver seleccion",
      href: "/?categoria=Juguetes#selected-category-results",
    };
  }

  const mothersDay = getNthWeekdayOfMonth(year, 9, 0, 3);
  if (withinWindow(mothersDay, campaignLeadDays, 2)) {
    return {
      variant: "standard",
      theme: "mothersday",
      eyebrow: "Dia de la Madre",
      title: "Un regalo bien pensado",
      message:
        "Una seleccion delicada, linda y practica para encontrar un regalo con mucho mimo.",
      meta: "Especial para mama",
      ctaLabel: "Ver seleccion",
      href: "#catalogo",
    };
  }

  const christmasStart = new Date(year, 11, 25);
  if (withinWindow(christmasStart, 24, 7)) {
    return {
      variant: "standard",
      theme: "christmas",
      eyebrow: "DE PARTE DE USB SHOP",
      title: "¡Felicidades!",
      message: "Que estas fiestas lleguen cargadas de alegría y buenos momentos.",
      meta: "",
      ctaLabel: "Ver catálogo",
      href: "#catalogo",
    };
  }

  return null;
};

const CampaignVisual = ({ theme }: { theme: CampaignTheme }) => {
  if (theme === "worldcup") {
    return (
      <div className="navbar-note-visual" aria-hidden="true">
        <div className="navbar-note-confetti">
          <span className="navbar-note-confetti-piece navbar-note-confetti-piece--1" />
          <span className="navbar-note-confetti-piece navbar-note-confetti-piece--2" />
          <span className="navbar-note-confetti-piece navbar-note-confetti-piece--3" />
          <span className="navbar-note-confetti-piece navbar-note-confetti-piece--4" />
          <span className="navbar-note-confetti-piece navbar-note-confetti-piece--5" />
        </div>
        <div className="navbar-note-flag">
          <span className="navbar-note-flag-sun" />
        </div>
      </div>
    );
  }

  if (theme === "fathersday") {
    return (
      <div className="navbar-note-visual navbar-note-visual--fathersday" aria-hidden="true">
        <span className="navbar-note-fathers-star navbar-note-fathers-star--1" />
        <span className="navbar-note-fathers-star navbar-note-fathers-star--2" />
        <span className="navbar-note-fathers-mustache" />
        <span className="navbar-note-fathers-tie" />
      </div>
    );
  }

  if (theme === "mothersday") {
    return (
      <div className="navbar-note-visual navbar-note-visual--mothersday" aria-hidden="true">
        <span className="navbar-note-heart navbar-note-heart--main" />
        <span className="navbar-note-heart navbar-note-heart--small" />
        <span className="navbar-note-flower navbar-note-flower--left" />
        <span className="navbar-note-flower navbar-note-flower--right" />
      </div>
    );
  }

  if (theme === "christmas") {
    return (
      <div className="navbar-note-visual navbar-note-visual--christmas" aria-hidden="true">
        <span className="navbar-note-snow navbar-note-snow--1" />
        <span className="navbar-note-snow navbar-note-snow--2" />
        <span className="navbar-note-snow navbar-note-snow--3" />
        <span className="navbar-note-snow navbar-note-snow--4" />
        <span className="navbar-note-snow navbar-note-snow--5" />
        <span className="navbar-note-snow navbar-note-snow--6" />
        <svg className="navbar-note-christmas-scene" viewBox="0 0 180 100" focusable="false">
          <path className="navbar-note-snow-ground" d="M7 87c32-6 55 5 88 0s53-5 78 0" />
          <g className="navbar-note-pine">
            <path d="M34 10 20 31h9L14 49h11L8 69h52L46 49h11L42 31h9L34 10Z" />
            <path className="navbar-note-pine-trunk" d="M30 66h9v16h-9z" />
            <path className="navbar-note-pine-star" d="m34 5 2.4 4.8 5.3.8-3.8 3.7.9 5.3-4.8-2.5-4.8 2.5.9-5.3-3.8-3.7 5.3-.8L34 5Z" />
            <circle className="navbar-note-pine-ornament navbar-note-pine-ornament--red" cx="26" cy="43" r="2.4" />
            <circle className="navbar-note-pine-ornament navbar-note-pine-ornament--gold" cx="43" cy="55" r="2.4" />
            <circle className="navbar-note-pine-ornament navbar-note-pine-ornament--red" cx="31" cy="62" r="2.2" />
          </g>
          <g className="navbar-note-sleigh">
            <path className="navbar-note-sleigh-runner" d="M73 77c16 12 60 11 80-4l8-7" />
            <path className="navbar-note-sleigh-body" d="M81 57h68l-5 15c-20 8-44 8-58 1l-5-7Z" />
            <path className="navbar-note-sleigh-trim" d="M87 64h57" />
            <path className="navbar-note-santa-coat" d="M104 57c0-9 5-14 15-14s15 5 15 14v8h-30z" />
            <path className="navbar-note-santa-belt" d="M105 56h28" />
            <circle className="navbar-note-santa-face" cx="119" cy="38" r="9" />
            <path className="navbar-note-santa-beard" d="M111 41c4 2 12 2 16 0l-2 8-6 5-6-5Z" />
            <path className="navbar-note-santa-hat" d="m109 34 3-10c6-5 13-2 16 4l4 7Z" />
            <path className="navbar-note-santa-hat-trim" d="M108 34h25" />
            <circle className="navbar-note-santa-hat-pom" cx="129" cy="27" r="3" />
            <rect className="navbar-note-present navbar-note-present--one" x="137" y="43" width="14" height="13" rx="2" />
            <path className="navbar-note-present-ribbon" d="M144 43v13m-7-8h14" />
            <rect className="navbar-note-present navbar-note-present--two" x="151" y="48" width="12" height="11" rx="2" />
            <path className="navbar-note-present-ribbon" d="M157 48v11m-6-7h12" />
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div className="navbar-note-visual navbar-note-visual--childrensday" aria-hidden="true">
      <img
        className="navbar-note-kids-showcase"
        src="/seasonal/childrensday-tech-showcase-v1.png"
        alt=""
      />
    </div>
  );
};

export default function Navbar({
  cartCount = 0,
  cartTotal = 0,
  onCartClick,
  showTrust = true,
  children,
}: NavbarProps) {
  const { approved, buyer, loading } = useBuyer();
  const [campaignBanner, setCampaignBanner] = useState<CampaignBanner | null>(null);
  const cartIsFull = cartCount > 0;

  useEffect(() => {
    setCampaignBanner(getAnnualCampaignBanner(new Date()));
  }, []);

  const cartPillContent = (
    <>
      <span className="cart-visual" aria-hidden="true">
        <svg
          viewBox="0 0 32 24"
          className={`cart-visual-svg ${
            cartIsFull ? "cart-visual-svg--full" : "cart-visual-svg--empty"
          }`}
          role="presentation"
        >
          {cartIsFull ? (
            <>
              <rect className="cart-box-shape cart-box-shape--back" x="9" y="6" width="6" height="5" rx="1" />
              <rect className="cart-box-shape cart-box-shape--mid" x="13" y="5" width="6" height="6" rx="1" />
              <rect className="cart-box-shape cart-box-shape--front" x="17" y="6" width="6" height="5" rx="1" />
            </>
          ) : null}
          <path
            className="cart-basket-shape"
            d="M5 5h4l2.4 9h11.5l2.8-7.5H12.2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle className="cart-wheel-shape" cx="13" cy="19" r="2.1" />
          <circle className="cart-wheel-shape" cx="22" cy="19" r="2.1" />
          <path
            className="cart-handle-shape"
            d="M4 4.5l-1.5-2"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span>Carrito</span>
      <span className="cart-count">{cartCount}</span>
      <span>${cartTotal.toLocaleString("es-AR")}</span>
    </>
  );

  return (
    <><header className="navbar">
      <div className={`navbar-top${buyer ? ' navbar-top--signed-in' : ''}`}>
        <div className="navbar-brand">
          <Link href="/" className="logo">
            <div className="logo-badge">
              <img src="/branding/usbshop-logo-flat-v2.png" alt="USB Shop" width={48} height={48} />
            </div>
            <div className="logo-text">
              <h1>
                <span className="logo-accent">USB</span> Shop
              </h1>
              <p>Accesorios, audio y tecnologia para tu dia a dia.</p>
            </div>
          </Link>
        </div>
        {children}
        {showTrust && campaignBanner ? (
          <Link
            href={campaignBanner.href}
            className={`navbar-note navbar-note--${campaignBanner.variant} navbar-note--${campaignBanner.theme}`}
            aria-label={`${campaignBanner.eyebrow}: ${campaignBanner.title || campaignBanner.message}`}
          >
            <CampaignVisual theme={campaignBanner.theme} />
            <div className="navbar-note-copy">
              <div className="navbar-note-topline">
                <span className="navbar-note-kicker">{campaignBanner.eyebrow}</span>
                {campaignBanner.theme !== "childrensday" && campaignBanner.theme !== "christmas" ? (
                  <span className="navbar-note-chip">Curaduria USB Shop</span>
                ) : null}
              </div>
              {campaignBanner.title ? (
                <strong className="navbar-note-title">{campaignBanner.title}</strong>
              ) : null}
              {campaignBanner.message ? (
                <span className="navbar-note-text">{campaignBanner.message}</span>
              ) : null}
              <div
                className={`navbar-note-footer ${
                  campaignBanner.meta ? "" : "navbar-note-footer--cta-only"
                }`}
              >
                {campaignBanner.meta ? (
                  <span className="navbar-note-meta">{campaignBanner.meta}</span>
                ) : null}
                <span className="navbar-note-cta">
                  {campaignBanner.ctaLabel}
                  <span aria-hidden="true">-&gt;</span>
                </span>
              </div>
            </div>
          </Link>
        ) : null}
        <div className={`navbar-account-actions${buyer ? ' navbar-account-actions--signed-in' : ''}`}>
        <BuyerNav />
        {approved && (onCartClick ? (
          <button type="button" className="cart-pill" onClick={onCartClick}>
            {cartPillContent}
          </button>
        ) : (
          <Link href="#carrito" className="cart-pill">
            {cartPillContent}
          </Link>
        ))}
        </div>
      </div>
      {!loading && !buyer && <p className="buyer-access-note">Ingresá para ver precios y comprar.</p>}
    </header><BuyerWelcome /></>
  );
}
