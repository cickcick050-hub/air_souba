/**
 * 東京発 航空券最安値・総費用ナビ メインアプリケーション
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'tokyo_air_scout_custom_records_v1';

  const MODE_LABELS = {
    walk: '徒歩',
    train: '電車',
    bus: 'バス',
    hotel: '宿泊',
    taxi: 'タクシー'
  };

  // ===== アプリケーション状態 =====
  const state = {
    routes: [],
    airportFilter: 'ALL',
    categoryFilter: 'ALL',
    regionFilter: 'ALL',
    searchQuery: '',
    sortBy: 'minAsc',
    selectedRouteId: null,
    selectedAirlineFilter: 'ALL',
    selectedRecordId: null,
    mobileView: 'detail' // 'detail' | 'list'
  };

  function isMobileViewport() {
    return window.innerWidth <= 860;
  }

  function setMobileView(view, shouldScrollTop) {
    state.mobileView = view;
    const layout = document.getElementById('mainLayout');
    if (layout) layout.setAttribute('data-mobile-view', view);
    const tabDetail = document.getElementById('mobileTabDetail');
    const tabList = document.getElementById('mobileTabList');
    if (tabDetail) tabDetail.classList.toggle('active', view === 'detail');
    if (tabList) tabList.classList.toggle('active', view === 'list');
    if (shouldScrollTop && isMobileViewport()) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function updateMobileFilterIndicator() {
    const btn = document.getElementById('toggleFiltersBtn');
    if (!btn) return;
    let activeCount = 0;
    if (state.airportFilter !== 'ALL') activeCount++;
    if (state.categoryFilter !== 'ALL') activeCount++;
    if (state.regionFilter !== 'ALL') activeCount++;
    if (state.sortBy !== 'minAsc') activeCount++;
    btn.classList.toggle('has-active', activeCount > 0);
    const isOpen = document.getElementById('collapsibleFilters')?.classList.contains('open');
    const arrow = isOpen ? '▴' : '▾';
    btn.textContent = activeCount > 0
      ? `絞り込み中 (${activeCount}) ${arrow}`
      : `絞り込み・並び替え ${arrow}`;
  }

  // ===== ユーティリティ =====
  function yen(n) {
    return '¥' + Math.round(Number(n) || 0).toLocaleString('ja-JP');
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateJp(isoDate) {
    const parts = String(isoDate).split('-');
    if (parts.length !== 3) return isoDate;
    const y = Number(parts[0]);
    const m = Number(parts[1]);
    const d = Number(parts[2]);
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const dt = new Date(y, m - 1, d);
    const wd = weekdays[dt.getDay()] || '';
    return `${y}/${m}/${d}（${wd}）`;
  }

  function formatDuration(min) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return h > 0 ? `${h}時間${m}分` : `${m}分`;
  }

  function calcMedian(numbers) {
    if (!numbers.length) return 0;
    const sorted = [...numbers].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) return sorted[mid];
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }

  function analyzeRoute(route, airlineFilter) {
    const filteredRecords = (airlineFilter && airlineFilter !== 'ALL')
      ? route.records.filter(r => r.airline === airlineFilter)
      : route.records;

    const records = filteredRecords.length ? filteredRecords : route.records;
    const prices = records.map(r => r.price);
    const median = calcMedian(prices);
    const avg = Math.round(prices.reduce((s, v) => s + v, 0) / Math.max(1, prices.length));

    const sorted = [...records].sort((a, b) => {
      if (a.price !== b.price) return a.price - b.price;
      return a.date.localeCompare(b.date);
    });

    const top10 = sorted.slice(0, 10).map((rec, idx) => {
      const access = window.TRANSPORT_ENGINE.evaluateAccessPlans(route, rec);
      return {
        rank: idx + 1,
        record: rec,
        access,
        minAccessTotal: access.bestPlan.accessTotal,
        minGrandTotal: access.bestPlan.grandTotal,
        bestAccessName: access.bestPlan.name
      };
    });

    const lowestItem = top10[0];
    const bestAccessItem = [...top10].sort((a, b) => a.minAccessTotal - b.minAccessTotal)[0];
    const bestTotalItem = [...top10].sort((a, b) => a.minGrandTotal - b.minGrandTotal)[0];
    const discountPct = median > 0
      ? Math.round(((median - lowestItem.record.price) / median) * 100)
      : 0;

    const monthly = [];
    for (let m = 1; m <= 12; m++) {
      const mRecs = records.filter(r => r.month === m);
      if (mRecs.length) {
        const mPrices = mRecs.map(r => r.price);
        monthly.push({
          month: m,
          min: Math.min(...mPrices),
          median: calcMedian(mPrices)
        });
      } else {
        monthly.push({ month: m, min: null, median: null });
      }
    }

    const airlines = Array.from(new Set(route.records.map(r => r.airline)));

    return {
      totalSamples: records.length,
      median,
      avg,
      top10,
      lowestItem,
      bestAccessItem,
      bestTotalItem,
      discountPct,
      monthly,
      airlines
    };
  }

  // 路線ごとのデフォルト統計キャッシュ（130+路線の高速検索・並び替え用）
  const statsCache = new Map();

  function getCachedRouteStats(route) {
    if (!statsCache.has(route.id)) {
      statsCache.set(route.id, analyzeRoute(route, 'ALL'));
    }
    return statsCache.get(route.id);
  }

  function updateFilterCounts() {
    const allCount = state.routes.length;
    const hndCount = state.routes.filter(r => r.origin === 'HND').length;
    const nrtCount = state.routes.filter(r => r.origin === 'NRT').length;
    const domCount = state.routes.filter(r => r.category === 'domestic').length;
    const intlCount = state.routes.filter(r => r.category === 'international').length;

    const af = document.getElementById('airportFilter');
    if (af) {
      const bAll = af.querySelector('[data-value="ALL"]');
      const bHnd = af.querySelector('[data-value="HND"]');
      const bNrt = af.querySelector('[data-value="NRT"]');
      if (bAll) bAll.textContent = `すべて (${allCount})`;
      if (bHnd) bHnd.textContent = `羽田 (${hndCount})`;
      if (bNrt) bNrt.textContent = `成田 (${nrtCount})`;
    }
    const cf = document.getElementById('categoryFilter');
    if (cf) {
      const bDom = cf.querySelector('[data-value="domestic"]');
      const bIntl = cf.querySelector('[data-value="international"]');
      if (bDom) bDom.textContent = `国内 (${domCount})`;
      if (bIntl) bIntl.textContent = `国際 (${intlCount})`;
    }
  }

  // ===== ローカル保存データ =====
  function loadRoutesWithCustomData() {
    const baseRoutes = window.FLIGHT_DATA.routes.map(r => ({
      ...r,
      records: r.records.map(rec => ({ ...rec }))
    }));
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const customMap = JSON.parse(saved);
        if (customMap && typeof customMap === 'object') {
          baseRoutes.forEach(route => {
            if (Array.isArray(customMap[route.id])) {
              route.records.push(...customMap[route.id]);
            }
          });
        }
      }
    } catch (e) {
      console.warn('カスタムデータの読み込みに失敗しました:', e);
    }
    return baseRoutes;
  }

  function saveCustomRecord(routeId, newRec) {
    let customMap = {};
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) customMap = JSON.parse(saved) || {};
    } catch (e) {
      customMap = {};
    }
    if (!Array.isArray(customMap[routeId])) customMap[routeId] = [];
    customMap[routeId].push(newRec);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(customMap));
  }

  // ===== 検索・フィルタ適用 =====
  function getFilteredRoutes() {
    const q = state.searchQuery.trim().toLowerCase();

    const enriched = state.routes
      .filter(r => {
        if (state.airportFilter !== 'ALL' && r.origin !== state.airportFilter) return false;
        if (state.categoryFilter !== 'ALL' && r.category !== state.categoryFilter) return false;
        if (state.regionFilter !== 'ALL') {
          if (state.regionFilter === '国内') {
            if (r.category !== 'domestic') return false;
          } else if (r.region !== state.regionFilter) {
            return false;
          }
        }
        if (q) {
          const airlinesStr = Array.from(new Set(r.records.map(rec => rec.airline))).join(' ');
          const hay = `${r.origin} ${r.originName} ${r.destCode} ${r.destCity} ${r.destAirport} ${r.region} ${airlinesStr}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map(route => ({
        route,
        stats: getCachedRouteStats(route)
      }));

    enriched.sort((a, b) => {
      switch (state.sortBy) {
        case 'medianAsc':
          return a.stats.median - b.stats.median;
        case 'accessAsc':
          return a.stats.bestAccessItem.minAccessTotal - b.stats.bestAccessItem.minAccessTotal;
        case 'totalAsc':
          return a.stats.bestTotalItem.minGrandTotal - b.stats.bestTotalItem.minGrandTotal;
        case 'discountDesc':
          return b.stats.discountPct - a.stats.discountPct;
        case 'minAsc':
        default:
          return a.stats.lowestItem.record.price - b.stats.lowestItem.record.price;
      }
    });

    return enriched;
  }

  function findCounterpartRoute(route) {
    const cityKey = route.destCity.split('（')[0];
    return state.routes.find(r =>
      r.id !== route.id &&
      r.origin !== route.origin &&
      (r.destCode === route.destCode || r.destCity.split('（')[0] === cityKey)
    ) || null;
  }

  // ===== 月別価格推移 SVG チャート =====
  function renderMonthlyChartSvg(monthly, annualMedian) {
    const W = 740;
    const H = 220;
    const padL = 64;
    const padR = 24;
    const padT = 26;
    const padB = 34;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;

    const validVals = monthly.map(m => m.min).filter(v => v != null);
    validVals.push(annualMedian);
    const minVal = Math.max(0, Math.floor((Math.min(...validVals) * 0.82) / 1000) * 1000);
    const maxVal = Math.ceil((Math.max(...validVals) * 1.12) / 1000) * 1000;
    const range = Math.max(1000, maxVal - minVal);

    const xOf = (idx) => padL + (idx + 0.5) * (chartW / 12);
    const yOf = (val) => padT + chartH - ((val - minVal) / range) * chartH;

    let gridSvg = '';
    for (let i = 0; i <= 3; i++) {
      const val = minVal + (range * i) / 3;
      const y = yOf(val);
      gridSvg += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#64748b">${yen(Math.round(val / 100) * 100)}</text>
      `;
    }

    const medY = yOf(annualMedian);
    const medianLineSvg = `
      <line x1="${padL}" y1="${medY.toFixed(1)}" x2="${W - padR}" y2="${medY.toFixed(1)}" stroke="#d97706" stroke-width="2" stroke-dasharray="6,4"/>
      <rect x="${W - padR - 124}" y="${Math.max(4, medY - 21).toFixed(1)}" width="122" height="18" rx="4" fill="#fffbeb" stroke="#fcd34d"/>
      <text x="${W - padR - 63}" y="${Math.max(16, medY - 8).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b45309">相場中央値 ${yen(annualMedian)}</text>
    `;

    const points = [];
    let barsSvg = '';
    let dotsSvg = '';
    let xLabelsSvg = '';
    const overallMin = Math.min(...monthly.map(m => m.min == null ? Infinity : m.min));

    monthly.forEach((m, idx) => {
      const x = xOf(idx);
      xLabelsSvg += `<text x="${x.toFixed(1)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#475569">${m.month}月</text>`;

      if (m.min != null) {
        const y = yOf(m.min);
        const barW = 24;
        const barH = Math.max(2, padT + chartH - y);
        const isMin = m.min === overallMin;
        points.push(`${x.toFixed(1)},${y.toFixed(1)}`);

        barsSvg += `<rect x="${(x - barW / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="4" fill="${isMin ? '#bbf7d0' : '#dbeafe'}" opacity="0.85"/>`;
        dotsSvg += `
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isMin ? 5.5 : 4}" fill="${isMin ? '#15803d' : '#0284c7'}" stroke="#ffffff" stroke-width="2">
            <title>2026年${m.month}月 最安値: ${yen(m.min)} / 月中央値: ${yen(m.median)}</title>
          </circle>
          <text x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="${isMin ? '800' : '600'}" fill="${isMin ? '#15803d' : '#0f4c81'}">${Math.round(m.min / 100) / 10}千</text>
        `;
      }
    });

    const polySvg = points.length > 1
      ? `<polyline fill="none" stroke="#0284c7" stroke-width="2.2" points="${points.join(' ')}"/>`
      : '';

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" style="min-width:560px;max-height:230px;display:block;" role="img" aria-label="過去1年間の月別最安値と年間中央値の推移グラフ">
        ${gridSvg}
        ${barsSvg}
        ${polySvg}
        ${medianLineSvg}
        ${dotsSvg}
        ${xLabelsSvg}
      </svg>
    `;
  }

  function buildExternalSearchLinks(route, record) {
    const airlineInfo = window.FLIGHT_DATA.airlines[record.airline];
    const officialUrl = airlineInfo ? airlineInfo.url : 'https://www.google.com/travel/flights';
    const googleFlightsUrl = `https://www.google.com/travel/flights?hl=ja&q=${encodeURIComponent(`Flights from ${route.origin} to ${route.destCode} one way`)}`;
    const skyscannerUrl = `https://www.skyscanner.jp/transport/flights/${route.origin.toLowerCase()}/${route.destCode.toLowerCase()}/`;
    return { officialUrl, googleFlightsUrl, skyscannerUrl };
  }

  // ===== サイドバー描画 =====
  function renderSidebar(filteredList) {
    const listEl = document.getElementById('routeList');
    const countEl = document.getElementById('routeCountBadge');
    const mobileCountEl = document.getElementById('mobileRouteCount');
    countEl.textContent = `${filteredList.length}件`;
    if (mobileCountEl) mobileCountEl.textContent = String(filteredList.length);

    if (!filteredList.length) {
      listEl.innerHTML = `<div class="empty-state">条件に一致する路線がありません。<br>検索キーワードやエリア・空港フィルタを変更してください。</div>`;
      return;
    }

    listEl.innerHTML = filteredList.map(({ route, stats }) => {
      const activeClass = route.id === state.selectedRouteId ? 'active' : '';
      const airportBadge = route.origin === 'HND'
        ? '<span class="badge badge-hnd">羽田 HND</span>'
        : '<span class="badge badge-nrt">成田 NRT</span>';
      const catBadge = route.category === 'domestic'
        ? '<span class="badge badge-dom">国内</span>'
        : '<span class="badge badge-intl">国際</span>';

      return `
        <button type="button" class="route-card ${activeClass}" data-route-id="${escapeHtml(route.id)}">
          <div class="route-card-top">
            <div class="badges-row">${airportBadge}${catBadge}</div>
            <span class="route-card-code">${escapeHtml(route.origin)} → ${escapeHtml(route.destCode)}</span>
          </div>
          <div class="route-card-city">
            <span>${escapeHtml(route.destCity)}</span>
          </div>
          <div class="route-card-metrics">
            <div class="metric-mini">
              <span class="metric-mini-label">過去1年最安</span>
              <span class="metric-mini-val price-low">${yen(stats.lowestItem.record.price)}</span>
            </div>
            <div class="metric-mini">
              <span class="metric-mini-label">相場(中央値)</span>
              <span class="metric-mini-val">${yen(stats.median)}</span>
            </div>
            <div class="metric-mini">
              <span class="metric-mini-label">空港まで最安</span>
              <span class="metric-mini-val price-total">${yen(stats.bestAccessItem.minAccessTotal)}</span>
            </div>
          </div>
        </button>
      `;
    }).join('');
  }

  // ===== 右メインペイン描画 =====
  function renderDetailPane(filteredList) {
    const pane = document.getElementById('detailPane');
    const selectedObj = filteredList.find(item => item.route.id === state.selectedRouteId) || filteredList[0];

    if (!selectedObj) {
      pane.innerHTML = `<div class="panel empty-state">左側の条件を調整して路線を選択してください。</div>`;
      return;
    }

    const route = selectedObj.route;
    state.selectedRouteId = route.id;
    const mobileLabel = document.getElementById('mobileSelectedLabel');
    if (mobileLabel) {
      mobileLabel.textContent = `${route.origin === 'HND' ? '羽田' : '成田'}→${route.destCity.split('（')[0]}`;
    }

    const stats = analyzeRoute(route, state.selectedAirlineFilter);
    let activeItem = stats.top10.find(item => item.record.id === state.selectedRecordId);
    if (!activeItem) {
      activeItem = stats.top10[0];
      state.selectedRecordId = activeItem.record.id;
    }

    const activeRec = activeItem.record;
    const activeAccess = activeItem.access;
    const airlineMeta = window.FLIGHT_DATA.airlines[activeRec.airline] || {
      type: 'AIRLINE',
      label: '航空会社',
      url: 'https://www.google.com/travel/flights',
      bookingTips: ['航空会社公式サイトとGoogle Flights / Skyscannerの価格を比較し、手荷物条件を確認してから予約してください。'],
      baggageNote: '航空会社の最新規定をご確認ください',
      paymentFee: '決済方法により異なります',
      checkinDeadline: { domestic: 30, international: 60 }
    };

    // 羽田 vs 成田 クロス比較
    const counterpart = findCounterpartRoute(route);
    let crossCompareHtml = '';
    if (counterpart) {
      const cpStats = analyzeRoute(counterpart, 'ALL');
      crossCompareHtml = `
        <div class="cross-compare-box">
          <div class="cross-compare-text">
            <strong>羽田 vs 成田 比較：</strong>
            ${escapeHtml(counterpart.originName)}発（${escapeHtml(counterpart.origin)}→${escapeHtml(counterpart.destCode)}）の過去1年最安は <strong>${yen(cpStats.lowestItem.record.price)}</strong>、空港までの最小アクセス費は <strong>${yen(cpStats.bestAccessItem.minAccessTotal)}</strong> です。
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="switchCounterpartBtn" data-target-route="${escapeHtml(counterpart.id)}">
            ${escapeHtml(counterpart.originName)}発に切り替える →
          </button>
        </div>
      `;
    }

    // 航空会社フィルタチップ
    const airlineChipsHtml = [
      `<button type="button" class="chip-btn ${state.selectedAirlineFilter === 'ALL' ? 'active' : ''}" data-airline="ALL">すべて (${route.records.length}件)</button>`,
      ...stats.airlines.map(al => {
        const cnt = route.records.filter(r => r.airline === al).length;
        return `<button type="button" class="chip-btn ${state.selectedAirlineFilter === al ? 'active' : ''}" data-airline="${escapeHtml(al)}">${escapeHtml(al)} (${cnt})</button>`;
      })
    ].join('');

    // TOP10テーブル行
    const top10RowsHtml = stats.top10.map(item => {
      const r = item.record;
      const isSelected = r.id === activeRec.id;
      const diffFromMedian = stats.median - r.price;
      const rankClass = item.rank <= 3 ? `rank-${item.rank}` : '';
      const accessBadge = item.access.hasSameDayPublic
        ? '<span class="badge badge-ok">電車/バス可</span>'
        : '<span class="badge badge-tight">前泊/タクシー要</span>';

      return `
        <tr class="${isSelected ? 'selected-row' : ''}" data-record-id="${escapeHtml(r.id)}" title="クリックしてこの便の空港までの時刻表・路線・総費用内訳を表示">
          <td data-mobile-date="${escapeHtml(formatDateJp(r.date))}"><span class="rank-pill ${rankClass}">${item.rank}</span></td>
          <td>
            <strong>${formatDateJp(r.date)}</strong>
            <div class="cell-sub">${escapeHtml(r.seasonNote || '')}${r.isSale ? ' <span class="badge badge-sale">セール</span>' : ''}</div>
          </td>
          <td>
            <strong>${escapeHtml(r.airline)}</strong> <span class="cell-sub">${escapeHtml(r.flightNo)}</span>
            <div class="cell-sub">${escapeHtml(route.originName)} ${escapeHtml(r.terminal)} / ${escapeHtml(r.fareType)}</div>
          </td>
          <td>
            <div class="flight-time-main">${escapeHtml(r.depTime)} → ${escapeHtml(r.arrTime)}</div>
            <div class="cell-sub">所要 約${formatDuration(route.flightDurationMin)}</div>
          </td>
          <td>
            <div class="price-cell">${yen(r.price)}</div>
            ${diffFromMedian > 0 ? `<div class="diff-tag">相場より -${yen(diffFromMedian)}</div>` : '<div class="cell-sub">相場並み</div>'}
          </td>
          <td>
            <div class="total-cell">${yen(item.minAccessTotal)}</div>
            <div class="cell-sub">${accessBadge} ${escapeHtml(item.bestAccessName.split('（')[0])}</div>
          </td>
        </tr>
      `;
    }).join('');

    // 空港までの交通手段・詳細タイムライン＆内訳カード一覧
    const transportCardsHtml = activeAccess.plans.map(plan => {
      const isBest = plan.id === activeAccess.bestPlan.id;
      const cardClass = [
        'transport-card',
        isBest ? 'best-plan' : '',
        !plan.feasible ? 'not-feasible' : ''
      ].filter(Boolean).join(' ');

      const statusBadgeClass = plan.status === 'ok' ? 'badge-ok' : (plan.status === 'tight' ? 'badge-tight' : 'badge-ng');

      const timelineHtml = plan.timeline.map(leg => {
        const modeLabel = MODE_LABELS[leg.mode] || leg.mode;
        const costHtml = leg.cost > 0
          ? `<span class="tl-cost">${yen(leg.cost)}</span>`
          : `<span class="tl-cost tl-cost-zero">0円</span>`;
        return `
          <li class="tl-row">
            <div class="tl-time">${escapeHtml(leg.depLabel)} → ${escapeHtml(leg.arrLabel)}</div>
            <div><span class="tl-mode tl-mode-${escapeHtml(leg.mode)}">${escapeHtml(modeLabel)}</span></div>
            <div class="tl-info">
              <div class="tl-line-name">${escapeHtml(leg.lineName)}</div>
              <div class="tl-section">${escapeHtml(leg.section)}（約${leg.durationMin}分）</div>
            </div>
            ${costHtml}
          </li>
        `;
      }).join('');

      const costItemsHtml = plan.costItems.map(item => `
        <li>
          <span>${escapeHtml(item.label)}</span>
          <strong>${yen(item.amount)}</strong>
        </li>
      `).join('');

      return `
        <article class="${cardClass}">
          <div>
            ${isBest ? '<div class="best-ribbon">★ この便の空港まで最安（おすすめ）</div>' : ''}
            <div class="tc-top">
              <h3 class="tc-name">${escapeHtml(plan.name)}</h3>
              <span class="badge ${statusBadgeClass}">${escapeHtml(plan.statusLabel)}</span>
            </div>
            <div class="tc-schedule" style="margin-top:6px;">
              <span><strong>自宅出発：</strong>${escapeHtml(plan.homeDepLabel)}</span>
              <span><strong>空港到着：</strong>${escapeHtml(plan.airportArrLabel)}</span>
              <span><strong>移動所要：</strong>約${plan.durationMin}分${plan.hotelCost > 0 ? '＋前泊' : ''}</span>
            </div>
          </div>

          <div class="tc-body">
            <ul class="timeline-list">
              ${timelineHtml}
            </ul>

            <aside class="tc-summary-panel">
              <div class="tc-total-header">
                <span class="tc-total-label">空港までの総費用<br><small>（交通費${plan.hotelCost > 0 ? '＋宿泊費' : ''}）</small></span>
                <span class="tc-total-price">${yen(plan.accessTotal)}</span>
              </div>

              <ul class="cost-breakdown-list">
                ${costItemsHtml}
              </ul>

              <div class="tc-ref-flight">
                <span>参考：航空券(${yen(activeRec.price)})込み合計</span>
                <strong>${yen(plan.grandTotal)}</strong>
              </div>
            </aside>
          </div>

          <p class="tc-note">${escapeHtml(plan.note)}</p>
        </article>
      `;
    }).join('');

    const extLinks = buildExternalSearchLinks(route, activeRec);
    const checkinMin = route.category === 'domestic'
      ? airlineMeta.checkinDeadline.domestic
      : airlineMeta.checkinDeadline.international;

    pane.innerHTML = `
      <!-- 1. 路線サマリー & KPI -->
      <section class="panel">
        <div class="mobile-back-row">
          <button type="button" class="btn btn-outline btn-sm" id="mobileBackToListBtn">← 他の路線を選ぶ（${filteredList.length}件）</button>
        </div>
        <div class="route-hero">
          <div>
            <div class="badges-row">
              <span class="badge ${route.origin === 'HND' ? 'badge-hnd' : 'badge-nrt'}">${escapeHtml(route.originName)}（${escapeHtml(route.origin)}）発</span>
              <span class="badge ${route.category === 'domestic' ? 'badge-dom' : 'badge-intl'}">${route.category === 'domestic' ? '国内線' : '国際線'}</span>
              <span class="badge badge-dom">${escapeHtml(route.region)}</span>
            </div>
            <h2 class="route-hero-title">
              ${escapeHtml(route.originName)} <span class="route-arrow">✈</span> ${escapeHtml(route.destCity)}
              <span class="route-card-code">${escapeHtml(route.origin)} → ${escapeHtml(route.destCode)}</span>
            </h2>
            <p class="route-hero-sub">到着空港：${escapeHtml(route.destAirport)} ／ 標準飛行時間：約${formatDuration(route.flightDurationMin)} ／ 集計サンプル：過去1年間 ${stats.totalSamples}件</p>
          </div>
        </div>

        ${crossCompareHtml}

        <div class="kpi-grid">
          <div class="kpi-card kpi-primary">
            <span class="kpi-label">過去1年の最安値（片道航空券）</span>
            <span class="kpi-value">${yen(stats.lowestItem.record.price)}</span>
            <div class="kpi-detail">
              <strong>${formatDateJp(stats.lowestItem.record.date)}</strong><br>
              ${escapeHtml(stats.lowestItem.record.airline)}（${escapeHtml(stats.lowestItem.record.flightNo)}） ${escapeHtml(stats.lowestItem.record.depTime)}発→${escapeHtml(stats.lowestItem.record.arrTime)}着
            </div>
          </div>

          <div class="kpi-card">
            <span class="kpi-label">過去1年の相場値（中央値）</span>
            <span class="kpi-value">${yen(stats.median)}</span>
            <div class="kpi-detail">
              平均値：${yen(stats.avg)}<br>
              最安値は相場より <strong>${yen(stats.median - stats.lowestItem.record.price)}（${stats.discountPct}%）安い</strong>
            </div>
          </div>

          <div class="kpi-card kpi-highlight kpi-clickable" id="jumpTransportCard" title="クリックして下の空港アクセス時刻表・内訳へ移動">
            <span class="kpi-label">選択便の空港までの最小総費用</span>
            <span class="kpi-value">${yen(activeAccess.bestPlan.accessTotal)}</span>
            <div class="kpi-detail">
              ${escapeHtml(activeAccess.bestPlan.name.split('（')[0])}<br>
              自宅 ${escapeHtml(activeAccess.bestPlan.homeDepLabel)}発 → 空港 ${escapeHtml(activeAccess.bestPlan.airportArrLabel)}着
            </div>
          </div>

          <div class="kpi-card">
            <span class="kpi-label">最安値が発生しやすい時期</span>
            <span class="kpi-value" style="font-size:1.03rem;line-height:1.35;margin-top:2px;">${escapeHtml(route.bestSeasonSummary)}</span>
            <div class="kpi-detail">
              GW・お盆（8月）・年末年始は相場中央値の1.3〜1.5倍以上に上昇する傾向があります。
            </div>
          </div>
        </div>
      </section>

      <!-- 2. 月別価格推移グラフ -->
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">過去1年間の月別最安値 vs 相場中央値（2026年1月〜12月）</h2>
            <p class="panel-sub">各月の最安値（緑＝年間最安月）と年間中央値（オレンジ破線）の比較。点にカーソルを合わせると月中央値も確認できます。</p>
          </div>
          <div class="chart-legend">
            <span class="legend-item"><span class="legend-swatch" style="background:#0284c7;"></span>月別最安値</span>
            <span class="legend-item"><span class="legend-swatch" style="background:#15803d;"></span>年間最安月</span>
            <span class="legend-item"><span class="legend-dashed"></span>年間相場（中央値）</span>
          </div>
        </div>
        <div class="mobile-chart-hint">← グラフは横にスワイプして12ヶ月分を確認できます →</div>
        <div class="chart-wrap">
          ${renderMonthlyChartSvg(stats.monthly, stats.median)}
        </div>
      </section>

      <!-- 3. 過去1年の安値TOP10 -->
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">過去1年の安値 TOP10（安い順に10件）</h2>
            <p class="panel-sub">行をクリックすると、下の「中野区若宮1-25-10 → 空港までの交通手段・時刻表・総費用内訳」と「予約方法」がその便に切り替わります。</p>
          </div>
        </div>

        <div class="airline-chips" role="group" aria-label="航空会社で絞り込み">
          ${airlineChipsHtml}
        </div>

        <div class="table-scroll">
          <table class="top10-table">
            <thead>
              <tr>
                <th>順位</th>
                <th>発生時期・シーズン</th>
                <th>航空会社・便名・ターミナル</th>
                <th>発着時間</th>
                <th>航空券価格（片道）</th>
                <th>空港までの総費用（若宮発）</th>
              </tr>
            </thead>
            <tbody>
              ${top10RowsHtml}
            </tbody>
          </table>
        </div>
      </section>

      <!-- 4. 中野区若宮1-25-10 → 空港までの交通手段・時刻表・総費用内訳 -->
      <section class="panel" id="transportSection">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">中野区若宮1-25-10 → ${escapeHtml(route.originName)} 交通手段・時刻表・総費用（空港まで）</h2>
            <p class="panel-sub">選択中の便に搭乗するための具体的な時刻・利用路線名・乗換手順と、空港までの総費用（交通費・高速代・宿泊費の内訳）を比較します。</p>
          </div>
        </div>

        <div class="selected-flight-banner">
          <div class="sfb-left">
            <div class="sfb-title">
              対象便：第${activeItem.rank}位 ${escapeHtml(activeRec.airline)} ${escapeHtml(activeRec.flightNo)}（${formatDateJp(activeRec.date)}）
            </div>
            <div class="sfb-meta">
              <strong>${escapeHtml(route.originName)} ${escapeHtml(activeRec.terminal)} ${escapeHtml(activeRec.depTime)}発 → ${escapeHtml(route.destCity)} ${escapeHtml(activeRec.arrTime)}着</strong> ／ 推奨空港到着：<strong>${escapeHtml(activeAccess.reqAirportArrLabel)}</strong>（出発${activeAccess.airportBufferMin}分前基準）
            </div>
          </div>
          <div class="sfb-alert ${activeAccess.hasSameDayPublic ? 'ok' : 'warn'}">
            ${activeAccess.hasSameDayPublic
              ? '✓ 電車・バスで無理なく空港へ到着できます'
              : '⚠ 始発電車では間に合いません：前泊または定額タクシーが必要です'}
          </div>
        </div>

        <div class="transport-grid">
          ${transportCardsHtml}
        </div>

        <div class="access-tips-box">
          <strong>出発拠点メモ（東京都中野区若宮1-25-10）：</strong>
          最寄り駅は<strong>${escapeHtml(activeAccess.nearestStation)}</strong>です（西武新宿線 野方駅 上り始発は平日・土休日とも <strong>04:44発</strong>）。
          雨天時や大きなスーツケースがある場合は、自宅前からJR高円寺駅・新宿駅までタクシー（高円寺駅まで約1,000円）で出てJR中央線やリムジンバスに接続する方法も便利です。定額タクシーは乗車1時間前〜前日までに事前予約してください。
        </div>
      </section>

      <!-- 5. 航空券の予約方法ガイド -->
      <section class="panel" id="bookingSection">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">航空券の予約方法＆最安値で買うコツ（${escapeHtml(activeRec.airline)}）</h2>
            <p class="panel-sub">選択中の便（${escapeHtml(activeRec.airline)} ${escapeHtml(activeRec.flightNo)} / ${escapeHtml(activeRec.fareType)}）に合わせた具体的な予約手順と注意点です。</p>
          </div>
        </div>

        <div class="booking-grid">
          <div class="booking-box">
            <h3>
              ${escapeHtml(activeRec.airline)} の運賃・予約条件
              <span class="badge ${airlineMeta.type === 'LCC' ? 'badge-sale' : 'badge-hnd'}">${escapeHtml(airlineMeta.label)}</span>
            </h3>
            <dl class="spec-list">
              <dt>発ターミナル</dt>
              <dd>${escapeHtml(route.originName)} ${escapeHtml(activeRec.terminal)}</dd>
              <dt>手荷物・座席</dt>
              <dd>${escapeHtml(airlineMeta.baggageNote)}</dd>
              <dt>支払手数料</dt>
              <dd>${escapeHtml(airlineMeta.paymentFee)}</dd>
              <dt>搭乗手続き締切</dt>
              <dd>出発の <strong>${checkinMin}分前</strong> まで（※余裕を持って${activeAccess.airportBufferMin}分前到着を推奨）</dd>
            </dl>
            <ul class="tips-ul">
              ${airlineMeta.bookingTips.map(t => `<li>${escapeHtml(t)}</li>`).join('')}
            </ul>
          </div>

          <div class="booking-box">
            <h3>失敗しない予約の4ステップ</h3>
            <ol class="booking-steps">
              <li><strong>相場の底値をカレンダーで確認：</strong>Google Flights や Skyscanner の「月間価格カレンダー」で、上記の相場中央値（${yen(stats.median)}）を下回る日程を探します。</li>
              <li><strong>航空会社公式サイトで直接予約：</strong>最安便を見つけたら原則「${escapeHtml(activeRec.airline)}公式サイト」で予約するのが最も安全です（欠航・遅延時の返金や振替がスムーズで、OTA手数料も防げます）。</li>
              <li><strong>手荷物・決済手数料と空港までの費用を確認：</strong>LCCの場合は受託手荷物・座席指定・支払手数料を加算し、さらに上の「若宮から空港までの総費用」と合わせて羽田発/成田発を比較します。</li>
              <li><strong>発券と同時に空港アクセスも手配：</strong>早朝便なら空港前泊ホテルまたは中野区定額タクシー、リムジンバス・スカイライナー利用ならWeb事前予約を同時に済ませましょう。</li>
            </ol>

            <div class="booking-links">
              <a href="${escapeHtml(extLinks.officialUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-sm">
                ${escapeHtml(activeRec.airline)} 公式サイトで予約 ↗
              </a>
              <a href="${escapeHtml(extLinks.googleFlightsUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                Google Flights で相場検索 ↗
              </a>
              <a href="${escapeHtml(extLinks.skyscannerUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">
                Skyscanner で最安検索 ↗
              </a>
            </div>
          </div>
        </div>
      </section>
    `;

    // 動的イベントバインド
    const cpBtn = document.getElementById('switchCounterpartBtn');
    if (cpBtn) {
      cpBtn.addEventListener('click', () => {
        const targetId = cpBtn.getAttribute('data-target-route');
        if (state.airportFilter !== 'ALL') {
          state.airportFilter = 'ALL';
          syncSegmentedUI('airportFilter', 'ALL');
        }
        state.selectedRouteId = targetId;
        state.selectedAirlineFilter = 'ALL';
        state.selectedRecordId = null;
        renderAll();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    const backListBtn = document.getElementById('mobileBackToListBtn');
    if (backListBtn) {
      backListBtn.addEventListener('click', () => {
        setMobileView('list', true);
      });
    }

    const jumpCard = document.getElementById('jumpTransportCard');
    if (jumpCard) {
      jumpCard.addEventListener('click', () => {
        const tSec = document.getElementById('transportSection');
        if (tSec) tSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    pane.querySelectorAll('.chip-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.selectedAirlineFilter = btn.getAttribute('data-airline');
        state.selectedRecordId = null;
        renderDetailPane(getFilteredRoutes());
      });
    });

    pane.querySelectorAll('.top10-table tbody tr').forEach(tr => {
      tr.addEventListener('click', () => {
        state.selectedRecordId = tr.getAttribute('data-record-id');
        renderDetailPane(getFilteredRoutes());
        const tSec = document.getElementById('transportSection');
        if (tSec) {
          tSec.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });
    });
  }

  function syncSegmentedUI(containerId, value) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('.seg-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-value') === value);
    });
  }

  function renderAll() {
    const filtered = getFilteredRoutes();
    if (!filtered.some(item => item.route.id === state.selectedRouteId)) {
      state.selectedRouteId = filtered.length ? filtered[0].route.id : null;
      state.selectedAirlineFilter = 'ALL';
      state.selectedRecordId = null;
    }
    renderSidebar(filtered);
    renderDetailPane(filtered);
  }

  // ===== モーダル＆データ管理 =====
  function setupDataModal() {
    const modal = document.getElementById('dataModal');
    const openBtn = document.getElementById('openDataModalBtn');
    const closeBtn = document.getElementById('closeDataModalBtn');
    const form = document.getElementById('addRecordForm');
    const routeSelect = document.getElementById('recRoute');
    const airlineDatalist = document.getElementById('airlineDatalist');
    const statusMsg = document.getElementById('dataStatusMsg');

    routeSelect.innerHTML = state.routes.map(r =>
      `<option value="${escapeHtml(r.id)}">${escapeHtml(r.originName)} → ${escapeHtml(r.destCity)}（${escapeHtml(r.origin)}-${escapeHtml(r.destCode)}）</option>`
    ).join('');

    airlineDatalist.innerHTML = Object.keys(window.FLIGHT_DATA.airlines).map(name =>
      `<option value="${escapeHtml(name)}"></option>`
    ).join('');

    const openModal = () => {
      if (state.selectedRouteId) routeSelect.value = state.selectedRouteId;
      statusMsg.textContent = '';
      modal.hidden = false;
    };
    const closeModal = () => { modal.hidden = true; };

    openBtn.addEventListener('click', openModal);
    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.hidden) closeModal();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const routeId = routeSelect.value;
      const date = document.getElementById('recDate').value;
      const price = parseInt(document.getElementById('recPrice').value, 10);
      const airline = document.getElementById('recAirline').value.trim();
      const flightNo = document.getElementById('recFlightNo').value.trim();
      const terminal = document.getElementById('recTerminal').value;
      const depTime = document.getElementById('recDepTime').value;
      const arrTime = document.getElementById('recArrTime').value;
      const fareType = document.getElementById('recFareType').value.trim() || 'ユーザー登録運賃';

      if (!routeId || !date || !price || !airline) return;

      const newRec = {
        id: `USR-${Date.now()}`,
        date,
        month: parseInt(date.split('-')[1], 10) || 1,
        price,
        airline,
        flightNo: flightNo || '---',
        depTime,
        arrTime,
        terminal,
        fareType,
        seasonNote: 'ユーザー追加データ',
        isSale: true
      };

      saveCustomRecord(routeId, newRec);
      statsCache.clear();
      state.routes = loadRoutesWithCustomData();
      updateFilterCounts();
      state.selectedRouteId = routeId;
      state.selectedAirlineFilter = 'ALL';
      state.selectedRecordId = newRec.id;

      renderAll();
      statusMsg.textContent = `✓ ${date} ${airline}（${yen(price)}）を追加し、中央値・TOP10を再計算しました。`;
      form.reset();
      routeSelect.value = routeId;
    });

    document.getElementById('exportJsonBtn').addEventListener('click', () => {
      const payload = {
        exportedAt: new Date().toISOString(),
        originAddress: window.TRANSPORT_ENGINE.ORIGIN_ADDRESS,
        routes: state.routes
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tokyo-flight-prices.json';
      a.click();
      URL.revokeObjectURL(url);
      statusMsg.textContent = '✓ 全路線の価格データを JSON ファイルとして出力しました。';
    });

    document.getElementById('importJsonInput').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const importedRoutes = Array.isArray(parsed) ? parsed : parsed.routes;
          if (!Array.isArray(importedRoutes) || !importedRoutes.length) {
            throw new Error('routes 配列が見つかりません');
          }
          statsCache.clear();
          state.routes = importedRoutes;
          updateFilterCounts();
          state.selectedRouteId = importedRoutes[0].id;
          state.selectedAirlineFilter = 'ALL';
          state.selectedRecordId = null;
          renderAll();
          statusMsg.textContent = `✓ ${importedRoutes.length}路線のJSONデータを読み込み、再集計しました。`;
        } catch (err) {
          statusMsg.textContent = `⚠ JSONの読み込みに失敗しました：${err.message}`;
        }
      };
      reader.readAsText(file, 'utf-8');
      e.target.value = '';
    });

    document.getElementById('resetDataBtn').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEY);
      statsCache.clear();
      state.routes = loadRoutesWithCustomData();
      updateFilterCounts();
      state.selectedAirlineFilter = 'ALL';
      state.selectedRecordId = null;
      renderAll();
      statusMsg.textContent = '✓ 初期データセットに戻しました。';
    });
  }

  // ===== 初期化 =====
  function init() {
    state.routes = loadRoutesWithCustomData();
    updateFilterCounts();

    // スマホ用ビュー切替タブ＆詳細絞り込みトグル
    document.getElementById('mobileViewTabs').addEventListener('click', (e) => {
      const btn = e.target.closest('.mvt-btn');
      if (!btn) return;
      setMobileView(btn.getAttribute('data-view'), true);
    });

    const toggleFiltersBtn = document.getElementById('toggleFiltersBtn');
    const collapsibleFilters = document.getElementById('collapsibleFilters');
    toggleFiltersBtn.addEventListener('click', () => {
      const isOpen = collapsibleFilters.classList.toggle('open');
      toggleFiltersBtn.setAttribute('aria-expanded', String(isOpen));
      updateMobileFilterIndicator();
    });

    document.getElementById('airportFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.airportFilter = btn.getAttribute('data-value');
      syncSegmentedUI('airportFilter', state.airportFilter);
      updateMobileFilterIndicator();
      if (isMobileViewport()) setMobileView('list', false);
      renderAll();
    });

    document.getElementById('categoryFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.categoryFilter = btn.getAttribute('data-value');
      syncSegmentedUI('categoryFilter', state.categoryFilter);
      if (state.categoryFilter === 'domestic' && state.regionFilter.startsWith('海外')) {
        state.regionFilter = 'ALL';
        document.getElementById('regionSelect').value = 'ALL';
      } else if (state.categoryFilter === 'international' && state.regionFilter === '国内') {
        state.regionFilter = 'ALL';
        document.getElementById('regionSelect').value = 'ALL';
      }
      updateMobileFilterIndicator();
      if (isMobileViewport()) setMobileView('list', false);
      renderAll();
    });

    document.getElementById('regionSelect').addEventListener('change', (e) => {
      state.regionFilter = e.target.value;
      updateMobileFilterIndicator();
      if (isMobileViewport()) setMobileView('list', false);
      renderAll();
    });

    const searchInput = document.getElementById('searchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    searchInput.addEventListener('input', () => {
      state.searchQuery = searchInput.value;
      clearBtn.hidden = !state.searchQuery;
      if (isMobileViewport() && state.searchQuery.trim().length > 0) {
        setMobileView('list', false);
      }
      renderAll();
    });
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      state.searchQuery = '';
      clearBtn.hidden = true;
      renderAll();
      searchInput.focus();
    });

    document.getElementById('sortSelect').addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      updateMobileFilterIndicator();
      renderAll();
    });

    document.getElementById('routeList').addEventListener('click', (e) => {
      const card = e.target.closest('.route-card');
      if (!card) return;
      const routeId = card.getAttribute('data-route-id');
      if (routeId) {
        const changed = routeId !== state.selectedRouteId;
        state.selectedRouteId = routeId;
        if (changed) {
          state.selectedAirlineFilter = 'ALL';
          state.selectedRecordId = null;
        }
        renderAll();
        if (isMobileViewport()) {
          setMobileView('detail', true);
        }
      }
    });

    updateMobileFilterIndicator();
    setupDataModal();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
