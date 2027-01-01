/**
 * 東京発 航空券最安値・総費用ナビ メインアプリケーション
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'tokyo_air_scout_custom_records_v1';

  // ===== アプリケーション状態 =====
  const state = {
    routes: [],
    airportFilter: 'ALL',
    categoryFilter: 'ALL',
    searchQuery: '',
    sortBy: 'totalAsc',
    selectedRouteId: null,
    selectedAirlineFilter: 'ALL',
    selectedRecordId: null
  };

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

  // 中央値（相場値）を計算
  function calcMedian(numbers) {
    if (!numbers.length) return 0;
    const sorted = [...numbers].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
      return sorted[mid];
    }
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }

  // 路線の統計情報（中央値・TOP10・最安総費用・月別推移）を算出
  function analyzeRoute(route, airlineFilter) {
    const filteredRecords = (airlineFilter && airlineFilter !== 'ALL')
      ? route.records.filter(r => r.airline === airlineFilter)
      : route.records;

    const records = filteredRecords.length ? filteredRecords : route.records;
    const prices = records.map(r => r.price);
    const median = calcMedian(prices);
    const avg = Math.round(prices.reduce((s, v) => s + v, 0) / Math.max(1, prices.length));

    // 安い順にソートし上位10件を抽出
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
        minGrandTotal: access.bestPlan.grandTotal,
        bestAccessName: access.bestPlan.name
      };
    });

    const lowestItem = top10[0];
    // TOP10の中で「若宮からの総費用」が最小の便も把握
    const bestTotalItem = [...top10].sort((a, b) => a.minGrandTotal - b.minGrandTotal)[0];
    const discountPct = median > 0
      ? Math.round(((median - lowestItem.record.price) / median) * 100)
      : 0;

    // 月別（1〜12月）の最安値・中央値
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

    // この路線に登場する航空会社一覧
    const airlines = Array.from(new Set(route.records.map(r => r.airline)));

    return {
      totalSamples: records.length,
      median,
      avg,
      top10,
      lowestItem,
      bestTotalItem,
      discountPct,
      monthly,
      airlines
    };
  }

  // ===== ローカル保存データの読み込み・統合 =====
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

  // ===== 検索・フィルタ適用済み路線リスト =====
  function getFilteredRoutes() {
    const q = state.searchQuery.trim().toLowerCase();

    const enriched = state.routes
      .filter(r => {
        if (state.airportFilter !== 'ALL' && r.origin !== state.airportFilter) return false;
        if (state.categoryFilter !== 'ALL' && r.category !== state.categoryFilter) return false;
        if (q) {
          const airlinesStr = Array.from(new Set(r.records.map(rec => rec.airline))).join(' ');
          const hay = `${r.origin} ${r.originName} ${r.destCode} ${r.destCity} ${r.destAirport} ${r.region} ${airlinesStr}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map(route => ({
        route,
        stats: analyzeRoute(route, 'ALL')
      }));

    enriched.sort((a, b) => {
      switch (state.sortBy) {
        case 'minAsc':
          return a.stats.lowestItem.record.price - b.stats.lowestItem.record.price;
        case 'medianAsc':
          return a.stats.median - b.stats.median;
        case 'discountDesc':
          return b.stats.discountPct - a.stats.discountPct;
        case 'totalAsc':
        default:
          return a.stats.bestTotalItem.minGrandTotal - b.stats.bestTotalItem.minGrandTotal;
      }
    });

    return enriched;
  }

  // 同じ目的地に対する対向空港（HND ⇔ NRT）の路線を検索
  function findCounterpartRoute(route) {
    const cityKey = route.destCity.split('（')[0];
    return state.routes.find(r =>
      r.id !== route.id &&
      r.origin !== route.origin &&
      (r.destCode === route.destCode || r.destCity.split('（')[0] === cityKey)
    ) || null;
  }

  // ===== 月別価格推移 SVG チャート描画 =====
  function renderMonthlyChartSvg(monthly, annualMedian) {
    const W = 740;
    const H = 220;
    const padL = 62;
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

    // グリッド線（4段階）
    let gridSvg = '';
    for (let i = 0; i <= 3; i++) {
      const val = minVal + (range * i) / 3;
      const y = yOf(val);
      gridSvg += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-width="1"/>
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#64748b">${yen(Math.round(val / 100) * 100)}</text>
      `;
    }

    // 年間中央値ライン
    const medY = yOf(annualMedian);
    const medianLineSvg = `
      <line x1="${padL}" y1="${medY.toFixed(1)}" x2="${W - padR}" y2="${medY.toFixed(1)}" stroke="#d97706" stroke-width="2" stroke-dasharray="6,4"/>
      <rect x="${W - padR - 118}" y="${Math.max(4, medY - 21).toFixed(1)}" width="116" height="18" rx="4" fill="#fffbeb" stroke="#fcd34d"/>
      <text x="${W - padR - 60}" y="${Math.max(16, medY - 8).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#b45309">相場中央値 ${yen(annualMedian)}</text>
    `;

    // 棒＋折れ線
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

  // ===== 予約リンクURL生成 =====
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
    countEl.textContent = `${filteredList.length}件`;

    if (!filteredList.length) {
      listEl.innerHTML = `<div class="empty-state">条件に一致する路線がありません。<br>検索キーワードや空港フィルタを変更してください。</div>`;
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
              <span class="metric-mini-label">若宮から総費用</span>
              <span class="metric-mini-val price-total">${yen(stats.bestTotalItem.minGrandTotal)}</span>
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

    // 選択航空会社フィルタに基づく集計
    const stats = analyzeRoute(route, state.selectedAirlineFilter);

    // 選択便を決定（未選択または現在TOP10外なら1位を選択）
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
      const curBest = stats.bestTotalItem.minGrandTotal;
      const cpBest = cpStats.bestTotalItem.minGrandTotal;
      const diff = Math.abs(curBest - cpBest);
      const winner = curBest <= cpBest
        ? `現在は<strong>${escapeHtml(route.originName)}発</strong>の方が若宮からの片道総費用で <strong>${yen(diff)}お得</strong> です`
        : `対向の<strong>${escapeHtml(counterpart.originName)}発</strong>の方が若宮からの片道総費用で <strong>${yen(diff)}お得</strong> です（航空券最安 ${yen(cpStats.lowestItem.record.price)} / 最小総費用 ${yen(cpBest)}）`;

      crossCompareHtml = `
        <div class="cross-compare-box">
          <div class="cross-compare-text">
            <strong>羽田 vs 成田 総費用比較：</strong>${winner}
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="switchCounterpartBtn" data-target-route="${escapeHtml(counterpart.id)}">
            ${escapeHtml(counterpart.originName)}発（${escapeHtml(counterpart.origin)}→${escapeHtml(counterpart.destCode)}）を見る →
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
    const bestTotalRecId = stats.bestTotalItem.record.id;
    const top10RowsHtml = stats.top10.map(item => {
      const r = item.record;
      const isSelected = r.id === activeRec.id;
      const isBestTotal = r.id === bestTotalRecId;
      const diffFromMedian = stats.median - r.price;
      const rankClass = item.rank <= 3 ? `rank-${item.rank}` : '';
      const accessBadge = item.access.hasSameDayPublic
        ? '<span class="badge badge-ok">電車/バス可</span>'
        : '<span class="badge badge-tight">前泊/タクシー要</span>';

      return `
        <tr class="${isSelected ? 'selected-row' : ''}" data-record-id="${escapeHtml(r.id)}" title="クリックしてこの便の若宮からの交通手段・総費用と予約方法を表示">
          <td><span class="rank-pill ${rankClass}">${item.rank}</span></td>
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
            <div class="total-cell">${yen(item.minGrandTotal)}${isBestTotal ? ' <span class="badge badge-ok">総費用最安</span>' : ''}</div>
            <div class="cell-sub">${accessBadge} ${escapeHtml(item.bestAccessName.split('（')[0])}</div>
          </td>
        </tr>
      `;
    }).join('');

    // 交通手段カード一覧
    const transportCardsHtml = activeAccess.plans.map(plan => {
      const isBest = plan.id === activeAccess.bestPlan.id;
      const cardClass = [
        'transport-card',
        isBest ? 'best-plan' : '',
        !plan.feasible ? 'not-feasible' : ''
      ].filter(Boolean).join(' ');

      const statusBadgeClass = plan.status === 'ok' ? 'badge-ok' : (plan.status === 'tight' ? 'badge-tight' : 'badge-ng');
      const stepsHtml = plan.routeSteps.map(s => `<li>${escapeHtml(s)}</li>`).join('');

      return `
        <article class="${cardClass}">
          <div>
            ${isBest ? '<div class="best-ribbon">★ この便の最小総費用（おすすめ）</div>' : ''}
            <div class="tc-top">
              <h3 class="tc-name">${escapeHtml(plan.name)}</h3>
              <span class="badge ${statusBadgeClass}">${escapeHtml(plan.statusLabel)}</span>
            </div>
          </div>

          <div class="tc-schedule">
            <span><strong>自宅出発目安：</strong>${escapeHtml(plan.homeDepLabel)}</span>
            <span><strong>空港到着目安：</strong>${escapeHtml(plan.airportArrLabel)}</span>
            <span><strong>移動時間：</strong>約${plan.durationMin}分</span>
          </div>

          <ol class="tc-steps">${stepsHtml}</ol>

          <p class="tc-note">${escapeHtml(plan.note)}</p>

          <div class="tc-cost-box">
            <div class="tc-breakdown">
              <div>航空券代：<strong>${yen(activeRec.price)}</strong></div>
              <div>交通費：<strong>${yen(plan.transitCost)}</strong>${plan.hotelCost > 0 ? ` ＋ 宿泊費目安：<strong>${yen(plan.hotelCost)}</strong>` : ''}</div>
              <div class="cell-sub">${escapeHtml(plan.costBreakdown)}</div>
            </div>
            <div class="tc-grand-total">
              <span class="tc-total-label">片道総費用（航空券＋交通${plan.hotelCost > 0 ? '＋宿泊' : ''}）</span>
              <span class="tc-total-price">${yen(plan.grandTotal)}</span>
            </div>
          </div>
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

          <div class="kpi-card kpi-highlight kpi-clickable" id="jumpBestTotalCard" data-best-rec="${escapeHtml(stats.bestTotalItem.record.id)}" title="クリックするとこの総費用最安便の交通手段・内訳を表示します">
            <span class="kpi-label">若宮1-25-10からの最小総費用（TOP10最安）</span>
            <span class="kpi-value">${yen(stats.bestTotalItem.minGrandTotal)}</span>
            <div class="kpi-detail">
              第${stats.bestTotalItem.rank}位 ${escapeHtml(stats.bestTotalItem.record.airline)}（${escapeHtml(stats.bestTotalItem.record.depTime)}発）<br>
              航空券 ${yen(stats.bestTotalItem.record.price)} ＋ ${escapeHtml(stats.bestTotalItem.bestAccessName.split('（')[0])} ${yen(stats.bestTotalItem.access.bestPlan.accessTotal)}
            </div>
          </div>

          <div class="kpi-card">
            <span class="kpi-label">最安値が発生しやすい時期</span>
            <span class="kpi-value" style="font-size:1.05rem;line-height:1.35;margin-top:2px;">${escapeHtml(route.bestSeasonSummary)}</span>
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
            <p class="panel-sub">各月の最安値（緑＝年間最安月）と年間中央値（オレンジ破線）の比較。バーや点にカーソルを合わせると詳細が見られます。</p>
          </div>
          <div class="chart-legend">
            <span class="legend-item"><span class="legend-swatch" style="background:#0284c7;"></span>月別最安値</span>
            <span class="legend-item"><span class="legend-swatch" style="background:#15803d;"></span>年間最安月</span>
            <span class="legend-item"><span class="legend-dashed"></span>年間相場（中央値）</span>
          </div>
        </div>
        <div class="chart-wrap">
          ${renderMonthlyChartSvg(stats.monthly, stats.median)}
        </div>
      </section>

      <!-- 3. 過去1年の安値TOP10 -->
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">過去1年の安値 TOP10（安い順に10件）</h2>
            <p class="panel-sub">行をクリックすると、下の「中野区若宮1-25-10からの交通手段・総費用」と「予約方法」がその便に切り替わります。</p>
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
                <th>若宮からの最小総費用</th>
              </tr>
            </thead>
            <tbody>
              ${top10RowsHtml}
            </tbody>
          </table>
        </div>
      </section>

      <!-- 4. 中野区若宮1-25-10からの交通手段・総費用シミュレーション -->
      <section class="panel" id="transportSection">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">中野区若宮1-25-10 からの交通手段・総費用シミュレーション</h2>
            <p class="panel-sub">選択中の便の出発時刻・ターミナル・国内/国際区分から、始発で間に合うか自動判定し、宿泊・タクシー含む片道総費用を比較します。</p>
          </div>
        </div>

        <div class="selected-flight-banner">
          <div class="sfb-left">
            <div class="sfb-title">
              対象便：第${activeItem.rank}位 ${escapeHtml(activeRec.airline)} ${escapeHtml(activeRec.flightNo)}（${formatDateJp(activeRec.date)}）
            </div>
            <div class="sfb-meta">
              <strong>${escapeHtml(route.originName)} ${escapeHtml(activeRec.terminal)} ${escapeHtml(activeRec.depTime)}発 → ${escapeHtml(route.destCity)} ${escapeHtml(activeRec.arrTime)}着</strong> ／ 航空券：<strong>${yen(activeRec.price)}</strong> ／ 推奨空港到着：<strong>${escapeHtml(activeAccess.reqAirportArrLabel)}</strong>（出発${activeAccess.airportBufferMin}分前基準）
            </div>
          </div>
          <div class="sfb-alert ${activeAccess.hasSameDayPublic ? 'ok' : 'warn'}">
            ${activeAccess.hasSameDayPublic
              ? '✓ 公共交通機関（電車/バス）で当日・前日夜移動が可能です'
              : '⚠ 始発電車では間に合いません：前泊または定額タクシーが必要です'}
          </div>
        </div>

        <div class="transport-grid">
          ${transportCardsHtml}
        </div>

        <div class="access-tips-box">
          <strong>出発拠点メモ（東京都中野区若宮1-25-10）：</strong>
          最寄り駅は<strong>${escapeHtml(activeAccess.nearestStation)}</strong>です（西武新宿線 野方駅 上り始発は平日・土休日とも <strong>4:44発</strong>）。
          雨天時や大きなスーツケースがある場合は、自宅前からJR高円寺駅・中野駅・新宿駅までメータータクシー（高円寺まで約1,000円）で出てリムジンバスやJR中央線に接続する方法も便利です。定額タクシーは必ず乗車1時間前〜前日までに各社（日本交通・km・東京無線等）またはGO/Uberアプリで事前予約してください。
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
              <li><strong>追加オプション＋交通費で総費用チェック：</strong>LCCの場合は受託手荷物・座席指定・支払手数料を加算し、さらに上の「若宮からの交通費・前泊費」を足して羽田発/成田発を比較します。</li>
              <li><strong>発券と同時に空港アクセスも手配：</strong>早朝便なら空港前泊ホテルまたは中野区定額タクシー、リムジンバス利用ならWeb事前予約を同時に済ませましょう。</li>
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
        // 対向空港が現在の空港フィルタで隠れている場合は ALL に戻す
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

    const jumpBestCard = document.getElementById('jumpBestTotalCard');
    if (jumpBestCard) {
      jumpBestCard.addEventListener('click', () => {
        state.selectedRecordId = jumpBestCard.getAttribute('data-best-rec');
        renderDetailPane(getFilteredRoutes());
        const tSec = document.getElementById('transportSection');
        if (tSec) {
          tSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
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

    // 路線セレクトと航空会社候補を初期化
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
      state.routes = loadRoutesWithCustomData();
      state.selectedRouteId = routeId;
      state.selectedAirlineFilter = 'ALL';
      state.selectedRecordId = newRec.id;

      renderAll();
      statusMsg.textContent = `✓ ${date} ${airline}（${yen(price)}）を追加し、中央値・TOP10を再計算しました。`;
      form.reset();
      routeSelect.value = routeId;
    });

    // JSON出力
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

    // JSON読込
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
          state.routes = importedRoutes;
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

    // 初期データリセット
    document.getElementById('resetDataBtn').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEY);
      state.routes = loadRoutesWithCustomData();
      state.selectedAirlineFilter = 'ALL';
      state.selectedRecordId = null;
      renderAll();
      statusMsg.textContent = '✓ 初期データセットに戻しました。';
    });
  }

  // ===== 初期化 =====
  function init() {
    state.routes = loadRoutesWithCustomData();

    // イベント設定：出発空港フィルタ
    document.getElementById('airportFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.airportFilter = btn.getAttribute('data-value');
      syncSegmentedUI('airportFilter', state.airportFilter);
      renderAll();
    });

    // イベント設定：国内/国際フィルタ
    document.getElementById('categoryFilter').addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      state.categoryFilter = btn.getAttribute('data-value');
      syncSegmentedUI('categoryFilter', state.categoryFilter);
      renderAll();
    });

    // イベント設定：検索入力
    const searchInput = document.getElementById('searchInput');
    const clearBtn = document.getElementById('clearSearchBtn');
    searchInput.addEventListener('input', () => {
      state.searchQuery = searchInput.value;
      clearBtn.hidden = !state.searchQuery;
      renderAll();
    });
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      state.searchQuery = '';
      clearBtn.hidden = true;
      renderAll();
      searchInput.focus();
    });

    // イベント設定：並び替え
    document.getElementById('sortSelect').addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      renderAll();
    });

    // イベント設定：サイドバー路線選択（イベント委譲）
    document.getElementById('routeList').addEventListener('click', (e) => {
      const card = e.target.closest('.route-card');
      if (!card) return;
      const routeId = card.getAttribute('data-route-id');
      if (routeId && routeId !== state.selectedRouteId) {
        state.selectedRouteId = routeId;
        state.selectedAirlineFilter = 'ALL';
        state.selectedRecordId = null;
        renderAll();
        if (window.innerWidth <= 860) {
          document.getElementById('detailPane').scrollIntoView({ behavior: 'smooth' });
        }
      }
    });

    setupDataModal();
    renderAll();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
