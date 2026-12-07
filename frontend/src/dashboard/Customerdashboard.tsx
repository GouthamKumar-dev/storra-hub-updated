import React, { useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import CategorySection from "../cart/CategorySection";
import { domainUrl } from "../utils/constant";
import FeaturedProducts from "../components/FeaturedProducts";
import { useAuth } from "../context/AuthContext";
import FooterSection from "../components/FooterSection";
import HeroSection from "../components/HeroSection";
import BannerCarousel from "../components/BannerCarousel";
import Loader from "../components/Loader";
import { useCart } from "../context/CartContext";
import toast, { Toaster } from "react-hot-toast";
import api from "../utils/api";
import CuratedLooksGallery from "../components/CuratedLooksGallery";
import DiscountPage from "../components/DiscountPage";
import CouponCarousel from "../components/CouponCarousel";
import AlternatingShowcase from "../components/AlternatingShowcase";
import { normalizeProduct } from "../utils/product";
import { isStorefrontPreview } from "../utils/preview";
import PageSeo from "../components/seo/PageSeo";
import { OrganizationJsonLd } from "../components/seo/JsonLd";
import { useSeoSettings } from "../context/SeoContext";
import { useBranding } from "../context/BrandingContext";
import { useHomepageStudioRuntime } from "../hooks/useHomepageStudioRuntime";
import {
  CustomBannerBlockView,
  StudioSectionWrapper,
  TrustStripBlockView,
} from "../components/StudioSectionWrapper";
import FreeformSectionView from "../components/FreeformSectionView";
import type { StudioSectionBlock, StudioSectionType } from "../types/homepageStudio";

const CLASSIC_ANCHOR_BY_TYPE: Partial<Record<StudioSectionType, string>> = {
  hero: "hero",
  coupons: "coupons",
  categories: "category",
  "promo-banners": "banner",
  "curated-looks": "carousel",
  discounts: "discount",
  featured: "featured",
  footer: "footer",
};

interface UserProfile {
  _id: string;
  username: string;
  email: string;
  role?: string;
}

interface Product {
  id: string;
  name: string;
  price: number;
  image?: string;
  category?: { name: string };
}

const Customerdashboard = () => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { seo } = useSeoSettings();
  const { branding } = useBranding();
  const storedRole = localStorage.getItem("role");

  const { cartItems, addToCart, fetchCart, openCartDrawer } = useCart();
  const { user, logout } = useAuth();
  const role = user.role?.toLowerCase() || storedRole?.toLowerCase() || null;

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isProfileLoading, setIsProfileLoading] = useState(true);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState<string | null>(null);
  const [featuredSection, setFeaturedSection] = useState({ title: "Featured Collections", subtitle: "" });

  const isAuthenticated = user.isAuthenticated;

  useEffect(() => {
    if (user.isInitialLoad || isStorefrontPreview()) return;
    if (user.role === "SUPER_ADMIN") {
      navigate("/super-admin-dashboard", { replace: true });
    } else if (user.role === "ADMIN") {
      navigate("/admin-dashboard", { replace: true });
    }
  }, [user.isInitialLoad, user.isAuthenticated, user.role, navigate]);

  useEffect(() => {
    const checkAuthAndFetchProfile = async () => {
      if (!isAuthenticated) {
        setIsProfileLoading(false);
        return;
      }
      setIsProfileLoading(true);
      try {
        const res = await api.get("/user/profile");
        setUserProfile(res.data.users);
        if (res.data.users?.role && !isStorefrontPreview()) {
          const role = res.data.users.role.toUpperCase();
          if (role === "SUPER_ADMIN") {
            localStorage.setItem("role", res.data.users.role);
            navigate("/super-admin-dashboard", { replace: true });
            return;
          } else if (role === "ADMIN") {
            localStorage.setItem("role", res.data.users.role);
            navigate("/admin-dashboard", { replace: true });
            return;
          }
        }
      } catch (e) {
        setUserProfile(null);
      } finally {
        setIsProfileLoading(false);
      }
    };
    checkAuthAndFetchProfile();
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    const fetchFeaturedProducts = async () => {
      setProductsLoading(true);
      setProductsError(null);
      try {
        const res = await api.get("/user/shop/products?featured=true");
        if (res.data && res.data.products) {
          setFeaturedProducts(res.data.products.map(normalizeProduct));
        } else {
          setFeaturedProducts([]);
        }
      } catch (e) {
        console.error("Error fetching products:", e);
        setProductsError("Could not load featured products.");
      } finally {
        setProductsLoading(false);
      }
    };
    fetchFeaturedProducts();
  }, []);

  useEffect(() => {
    api
      .get("/home-banners?type=DISCOUNT_PANEL")
      .then(({ data }) => {
        if (data.featuredSection?.title) {
          setFeaturedSection({
            title: data.featuredSection.title,
            subtitle: data.featuredSection.subtitle ?? "",
          });
        }
      })
      .catch(() => {});
  }, []);

  const handleLogoutClick = () => {
    logout();
  };

  const handleGatedNavigation = (
    e: React.MouseEvent,
    path: string,
    isProtected: boolean,
  ) => {
    if (isProtected && !isAuthenticated) {
      e.preventDefault();
      toast("Please log in to view this page.");
      setTimeout(() => navigate("/"), 1500);
    } else if (isProtected && role === "admin") {
      e.preventDefault();
      navigate("/admin-dashboard");
    } else {
      navigate(path);
    }
  };

  if (user.isInitialLoad) {
    return <Loader />;
  }

  const scroll = (direction: "left" | "right") => {
    if (scrollContainerRef.current) {
      const scrollAmount = direction === "left" ? -300 : 300;
      scrollContainerRef.current.scrollBy({
        left: scrollAmount,
        behavior: "smooth",
      });
    }
  };

  const handleAddToCart = async (product: Product) => {
    if (!isAuthenticated || role !== "customer") {
      toast("Please log in to add items to your cart.");
      setTimeout(() => navigate("/"), 1500);
      return;
    }
    if (isAdding) return;
    setIsAdding(product.id);
    try {
      const isAlreadyInCart = cartItems.some(
        (item: { productId: string }) => item.productId === product.id,
      );
      if (isAlreadyInCart) {
        toast("Already in your cart", { duration: 1500 });
        openCartDrawer();
        return;
      }
      await addToCart(product.id);
      toast.success(`${product.name} added to cart!`, {
        duration: 1500,
      });
      fetchCart();
      openCartDrawer();
    } catch (e) {
      const err = e as any;
      console.error("Error adding to cart:", err);
      if (err.response?.status === 401) {
        toast.error("Session expired. Please log in again.");
        setTimeout(() => navigate("/"), 1500);
      } else {
        toast.error(err.response?.data?.message || "Failed to add to cart.");
      }
    } finally {
      setIsAdding(null);
    }
  };

  const getImageUrl = (imagePath?: string): string => {
    if (!imagePath) return "https://via.placeholder.com/300?text=No+Image";
    return imagePath.startsWith("http")
      ? imagePath
      : `${domainUrl}/${imagePath}`;
  };

  const handleUserIconClick = () => {
    if (!isAuthenticated || role !== "customer") {
      navigate("/");
      return;
    }
    navigate("/profile");
  };


  if (role === "admin" && !isStorefrontPreview()) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-gray-50">
        <p className="text-gray-600 font-medium">Redirecting to Admin...</p>
      </div>
    );
  }

  const { blocks, isPreview, selectedSectionId, notifySelectSection } =
    useHomepageStudioRuntime("classic");
  const hasLeadingHero = blocks.find((block) => block.visible)?.type === "hero";

  const [isHeroReady, setIsHeroReady] = useState(false);
  const [showContent, setShowContent] = useState(!hasLeadingHero || isPreview);

  useEffect(() => {
    if (!hasLeadingHero || isPreview) {
      setShowContent(true);
      return;
    }
    if (isHeroReady) {
      const timer = setTimeout(() => {
        setShowContent(true);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isHeroReady, hasLeadingHero, isPreview]);

  const pendingAnchorRef = useRef<string | null>(null);

  // Homepage Manager's preview iframe (StorefrontPreviewFrame.tsx) posts a scroll-to
  // request per tab so the admin sees the section they're editing without hunting for
  // it on the full page. No-op outside the preview iframe — nothing else sends this.
  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === "STORRA_SCROLL_TO" && typeof event.data.anchor === "string") {
        const anchor = event.data.anchor;
        const el = document.getElementById(anchor);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          pendingAnchorRef.current = anchor;
        }
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  useEffect(() => {
    if (showContent && pendingAnchorRef.current) {
      const anchor = pendingAnchorRef.current;
      const timer = setTimeout(() => {
        document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [showContent]);

  const renderClassicBlock = (block: StudioSectionBlock) => {
    switch (block.type) {
      case "hero":
        return <HeroSection onReady={() => setIsHeroReady(true)} />;
      case "coupons":
        return <CouponCarousel />;
      case "categories":
        return <CategorySection />;
      case "promo-banners":
        return <BannerCarousel />;
      case "curated-looks":
        return <CuratedLooksGallery />;
      case "discounts":
        return <DiscountPage />;
      case "featured":
        return (
          <div id="pre-footer" className="w-full">
            <AlternatingShowcase
              handpickedProducts={featuredProducts}
              productsLoading={productsLoading}
              productsError={productsError}
              sectionTitle={block.headerTitle || featuredSection.title}
              sectionSubtitle={block.headerSubtitle || featuredSection.subtitle || undefined}
            />
          </div>
        );
      case "custom-banner":
        return <CustomBannerBlockView block={block} />;
      case "trust-strip":
        return <TrustStripBlockView block={block} />;
      case "freeform-section":
        return <FreeformSectionView block={block} />;
      case "footer":
        return <FooterSection />;
      default:
        return null;
    }
  };

  return (
    <div className="bg-white">
      <PageSeo
        title={seo.homeTitle?.trim() || branding.companyName || "Home"}
        description={seo.homeDescription?.trim() || branding.companyTagline}
        path="/"
      />
      <OrganizationJsonLd />
      {blocks.map((block) => {
        if (block.type !== "hero" && hasLeadingHero && !showContent) return null;
        return (
          <StudioSectionWrapper
            key={block.id}
            block={block}
            homeOrderBlock
            anchorId={CLASSIC_ANCHOR_BY_TYPE[block.type]}
            isPreview={isPreview}
            isSelected={selectedSectionId === block.id}
            onSelect={notifySelectSection}
          >
            {renderClassicBlock(block)}
          </StudioSectionWrapper>
        );
      })}
    </div>
  );
};

export default Customerdashboard;
