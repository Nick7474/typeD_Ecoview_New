/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ScrollToPlugin } from 'gsap/ScrollToPlugin';
import { ChevronUp, User, Bell } from 'lucide-react';
import { MAIN_IMAGES } from './constants';

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin);

const IMAGES = MAIN_IMAGES;

// 22단위 타임라인에서 각 정지 구간의 중앙값 (GSAP · 도트 · 키보드 공용)
const SNAP_POINTS = [0.5/22, 3.5/22, 6.5/22, 9.5/22, 12.5/22, 15.5/22, 18.5/22, 21.5/22];

// 실시간 scrollY로 현재 섹션 인덱스를 계산 (stale ref 의존 금지)
function calcCurrentIndex(
  scrollY: number,
  st: { start: number; end: number } | null
): number {
  if (!st) return 0;
  const progress = Math.max(0, Math.min(1, (scrollY - st.start) / (st.end - st.start)));
  let closest = 0;
  let minDiff = Infinity;
  SNAP_POINTS.forEach((point, i) => {
    const diff = Math.abs(progress - point);
    if (diff < minDiff) { minDiff = diff; closest = i; }
  });
  return closest;
}

export default function App() {
  const containerRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const imagesRef = useRef<(HTMLImageElement | null)[]>([]);
  const [activeDot, setActiveDot] = useState(0);
  const [showTopBtn, setShowTopBtn] = useState(false);

  // 연타 방지 가드 — onComplete / 95% 진행 시 해제
  const isAnimating = useRef(false);
  // ScrollTrigger 실제 start/end 픽셀값 보관
  const scrollTriggerRef = useRef<{ start: number; end: number } | null>(null);

  // ─────────────────────────────────────────────
  // 섹션 이동 공용 함수 (도트 클릭 · 키보드 모두 사용)
  // ─────────────────────────────────────────────
  const scrollToDot = useCallback((index: number) => {
    const st = scrollTriggerRef.current;
    const start = st?.start ?? 0;
    const total = st ? (st.end - st.start) : 60 * window.innerHeight;
    const targetY = start + SNAP_POINTS[index] * total;

    // ① 이전 scroll 트윈(snap 잔상 포함) 완전 제거 → 충돌 방지
    gsap.killTweensOf(window);

    // ② GSAP ScrollToPlugin으로 단독 구동 (브라우저 smooth scroll과 충돌 없음)
    const tween = gsap.to(window, {
      scrollTo: targetY,
      duration: 1.5,
      ease: 'power2.inOut',
      onUpdate: () => {
        // ③ 95% 진행 시점 early unlock → 다음 입력 즉시 수신 가능
        if (tween && tween.progress() > 0.95) {
          isAnimating.current = false;
        }
      },
      onComplete: () => {
        isAnimating.current = false;
      },
    });
  }, []);

  // ─────────────────────────────────────────────
  // 페이지 진입 시 포커스 자동화
  // ─────────────────────────────────────────────
  useEffect(() => {
    window.focus();
  }, []);

  // ─────────────────────────────────────────────
  // 포커스 강제 유지 (visibilitychange · focus)
  // ─────────────────────────────────────────────
  useEffect(() => {
    const onVisibilityChange = () => { if (!document.hidden) window.focus(); };
    const onWindowFocus = () => window.focus();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onWindowFocus);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, []);

  // ─────────────────────────────────────────────
  // 키보드 네비게이션 (ArrowDown / ArrowUp)
  // ─────────────────────────────────────────────
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;

      // 브라우저 기본 스크롤 및 상위 이벤트 완전 차단
      e.preventDefault();
      e.stopPropagation();

      if (isAnimating.current) return;

      // activeDotRef(비동기) 대신 실시간 scrollY로 현재 인덱스 강제 계산
      const currentIndex = calcCurrentIndex(window.scrollY, scrollTriggerRef.current);
      const next = e.key === 'ArrowDown'
        ? Math.min(currentIndex + 1, IMAGES.length - 1)
        : Math.max(currentIndex - 1, 0);

      if (next === currentIndex) return;

      isAnimating.current = true;
      // activeDot 즉시 동기화 → 우측 서클 버튼 상태가 이동 시작과 동시에 반영
      setActiveDot(next);
      scrollToDot(next);
    };

    // passive: false → e.preventDefault() 보장
    window.addEventListener('keydown', handleKeyDown, { passive: false });
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [scrollToDot]);

  // ─────────────────────────────────────────────
  // GSAP ScrollTrigger 애니메이션
  // ─────────────────────────────────────────────
  useEffect(() => {
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: containerRef.current,
          start: "top top",
          end: "+=6000vh",
          pin: true,
          scrub: true,
          snap: {
            snapTo: SNAP_POINTS,
            duration: { min: 0.8, max: 1.0 },
            delay: 0.2,
            ease: "power2.inOut"
          },
          onUpdate: (self) => {
            // 마우스 휠 스크롤 시 활성 도트 동기화
            let closestIndex = 0;
            let minDiff = Infinity;
            SNAP_POINTS.forEach((point, i) => {
              const diff = Math.abs(self.progress - point);
              if (diff < minDiff) { minDiff = diff; closestIndex = i; }
            });
            setActiveDot(closestIndex);

            setShowTopBtn(self.scroll() > window.innerHeight);
          }
        }
      });

      // ScrollTrigger 인스턴스 저장 → calcCurrentIndex · scrollToDot에서 실측값 참조
      if (tl.scrollTrigger) {
        scrollTriggerRef.current = tl.scrollTrigger as { start: number; end: number };
      }

      // 초기 상태 세팅
      gsap.set(imagesRef.current[0], { opacity: 1, y: 0 });
      gsap.set(imagesRef.current[1], { opacity: 0, y: 0 });
      gsap.set(imagesRef.current[2], { opacity: 0, y: 0 });
      gsap.set(imagesRef.current[3], { opacity: 1, y: "100%" });
      gsap.set(imagesRef.current[4], { opacity: 1, y: "100%" });
      gsap.set(imagesRef.current[5], { opacity: 1, y: "100%" });
      gsap.set(imagesRef.current[6], { opacity: 1, y: "100%" });
      gsap.set(imagesRef.current[7], { opacity: 1, y: "100%" });

      // ==========================================
      // [GNB 다크 모드 설정 - 초기 상태]
      // ==========================================
      gsap.set(navRef.current, {
        backgroundColor: "rgba(255, 255, 255, 0.05)",
        borderColor: "rgba(255, 255, 255, 0.1)",
        boxShadow: "none"
      });
      gsap.set(".logo-platform", { color: "rgba(255,255,255,0.8)" });
      gsap.set(".logo-ecoview", { color: "#48B17C" });
      gsap.set(".nav-link", { color: "white" });
      gsap.set(".nav-user-name", { color: "white" });
      gsap.set(".nav-icon", { color: "white" });

      // [Section A] 이미지 1~3: 크로스 페이드
      tl.to({}, { duration: 1 }) // 0~1: 이미지 1 정지

        // ==========================================
        // [GNB 화이트 모드 전환]
        // ==========================================
        .to(navRef.current, {
          backgroundColor: "white",
          borderColor: "#e5e7eb",
          boxShadow: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
          duration: 2
        }, 1)
        .to(".logo-platform", { color: "#444444", duration: 2 }, 1)
        // logo-ecoview는 브랜드 아이덴티티 보호를 위해 색상 변경에서 제외
        .to(".nav-link", { color: "#444444", duration: 2 }, 1)
        .to(".nav-user-name", { color: "#444444", duration: 2 }, 1)
        .to(".nav-icon", { color: "#444444", duration: 2 }, 1)

        .to(imagesRef.current[0], { opacity: 0, duration: 2 }, 1) // 이미지 1 페이드 아웃
        .to(imagesRef.current[1], { opacity: 1, duration: 2 }, 1) // 1~3: 이미지 2 페이드 인
        .to({}, { duration: 1 }) // 3~4: 이미지 2 정지
        .to(imagesRef.current[1], { opacity: 0, duration: 2 }, 4) // 이미지 2 페이드 아웃
        .to(imagesRef.current[2], { opacity: 1, duration: 2 }, 4) // 4~6: 이미지 3 페이드 인
        .to({}, { duration: 1 }) // 6~7: 이미지 3 정지

      // [Section B] 이미지 4~8: 레이어 적층 슬라이드
        .to(imagesRef.current[3], { y: "0%", duration: 2 }) // 7~9: 이미지 4 슬라이드 업
        .to({}, { duration: 1 }) // 9~10: 이미지 4 정지
        .to(imagesRef.current[4], { y: "0%", duration: 2 }) // 10~12: 이미지 5 슬라이드 업
        .to({}, { duration: 1 }) // 12~13: 이미지 5 정지
        .to(imagesRef.current[5], { y: "0%", duration: 2 }) // 13~15: 이미지 6 슬라이드 업
        .to({}, { duration: 1 }) // 15~16: 이미지 6 정지
        .to(imagesRef.current[6], { y: "0%", duration: 2 }) // 16~18: 이미지 7 슬라이드 업
        .to({}, { duration: 1 }) // 18~19: 이미지 7 정지
        .to(imagesRef.current[7], { y: "0%", duration: 2 }) // 19~21: 이미지 8 슬라이드 업
        .to({}, { duration: 1 }); // 21~22: 이미지 8 정지

    // 주의: 스코프를 containerRef로 한정하면 nav 내부 셀렉터(.nav-link 등)가
    // 검색 범위에서 제외되어 색상 변경이 무효화됨 → 스코프 미지정으로 전체 document 검색
    });

    return () => ctx.revert();
  }, []);

  const scrollToTop = () => {
    gsap.killTweensOf(window);
    gsap.to(window, { scrollTo: 0, duration: 1.5, ease: 'power2.inOut' });
  };

  return (
    // tabIndex={0}: 키보드 이벤트를 받을 수 있도록 포커스 가능하게 설정
    <div className="relative bg-black outline-none" tabIndex={0}>
      {/* 상단 고정 풀위드 GNB */}
      {/* transition-all 제거: GSAP가 backgroundColor·borderColor·color를 직접 제어하므로
           CSS 트랜지션과 이중 충돌 방지 */}
      <nav ref={navRef} className="fixed top-0 left-0 z-50 w-full h-[80px] border-b border-white/10 bg-white/5 px-20 flex items-center justify-between">
        {/* 로고 영역 */}
        <div className="flex items-center gap-3 cursor-pointer z-10">
          <img
            src="/assets/images/logo.png"
            alt="ECOVIEW 심볼"
            className="h-10 w-auto object-contain"
          />
          <div className="flex flex-col leading-none gap-0.5">
            <span className="logo-platform text-[12px] font-bold tracking-tight text-white">광명시 통합플랫폼</span>
            <span className="logo-ecoview text-[19px] font-black tracking-tighter text-[#48B17C]">ECOVIEW</span>
          </div>
        </div>

        {/* 메뉴 링크 영역 */}
        <div className="hidden lg:flex items-center gap-14">
          <a href="#" className="nav-link font-bold text-[16px] text-white hover:text-[#48B17C] transition-colors whitespace-nowrap">시민 참여</a>
          <a href="#" className="nav-link font-bold text-[16px] text-white hover:text-[#48B17C] transition-colors whitespace-nowrap">데이터</a>
          <a href="#" className="nav-link font-bold text-[16px] text-white hover:text-[#48B17C] transition-colors whitespace-nowrap">탄소중립 스마트도시</a>
          <a href="#" className="nav-link font-bold text-[16px] text-white hover:text-[#48B17C] transition-colors whitespace-nowrap">도시지표</a>
          <a href="#" className="nav-link font-bold text-[16px] text-white hover:text-[#48B17C] transition-colors whitespace-nowrap">스마트 시티맵</a>
          <a href="#" className="nav-link font-bold text-[16px] text-white hover:text-[#48B17C] transition-colors whitespace-nowrap">이용안내</a>
        </div>

        {/* 우측 사용자 정보 영역 */}
        <div className="flex items-center gap-8 z-10">
          <div className="flex items-center gap-2.5 cursor-pointer hover:opacity-70 transition-opacity text-white">
            <User size={20} className="nav-icon" />
            <span className="nav-user-name font-bold text-[15px]">홍길동</span>
          </div>
          <div className="relative cursor-pointer hover:opacity-70 transition-opacity text-white">
            <Bell size={22} className="nav-icon" />
            <span className="absolute -top-1.5 -right-1.5 bg-[#FF5252] text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center border border-white">
              1
            </span>
          </div>
        </div>
      </nav>

      {/* 메인 핀(Pinned) 컨테이너 */}
      <div ref={containerRef} className="h-screen w-full overflow-hidden relative">
        {IMAGES.map((src, index) => (
          <img
            key={index}
            ref={(el) => (imagesRef.current[index] = el)}
            src={src}
            alt={`Parallax Layer ${index + 1}`}
            className="absolute top-0 left-0 w-full h-full object-cover will-change-transform"
            style={{
              zIndex: index,
              opacity: index === 0 ? 1 : (index < 3 ? 0 : 1),
              transform: index >= 3 ? 'translateY(100%)' : 'translateY(0)',
            }}
          />
        ))}
      </div>

      {/* 우측 도트 네비게이션 */}
      <div className="fixed right-6 top-1/2 -translate-y-1/2 flex flex-col gap-4 z-50">
        {IMAGES.map((_, index) => (
          <button
            key={index}
            onClick={() => scrollToDot(index)}
            className={`w-3 h-3 rounded-full transition-all duration-300 ${
              activeDot === index
                ? 'bg-[#48B17C] scale-125 shadow-[0_0_10px_rgba(72,177,124,0.8)]'
                : 'bg-white/30 hover:bg-white/60'
            }`}
            aria-label={`Go to section ${index + 1}`}
          />
        ))}
      </div>

      {/* Top 버튼 */}
      <button
        onClick={scrollToTop}
        className={`fixed bottom-8 right-8 p-3 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white transition-all duration-500 z-50 hover:bg-white/20 hover:scale-110 ${
          showTopBtn ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10 pointer-events-none'
        }`}
        aria-label="Scroll to top"
      >
        <ChevronUp size={24} />
      </button>
    </div>
  );
}
