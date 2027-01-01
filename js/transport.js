/**
 * 東京都中野区若宮1-25-10 発 → 羽田空港(HND) / 成田空港(NRT)
 * 空港までの交通手段（時刻・路線名・種別・区間運賃内訳・前泊・定額タクシー）計算エンジン
 */
(function (global) {
  'use strict';

  const ORIGIN_ADDRESS = '東京都中野区若宮1-25-10';
  const NEAREST_STATION = '西武新宿線「野方駅」（徒歩約6分）／「都立家政駅」（徒歩約9分）';

  function parseTimeToMin(hhmm) {
    const parts = String(hhmm || '09:00').split(':');
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    return h * 60 + m;
  }

  function formatMin(totalMin) {
    let dayOffset = 0;
    let m = totalMin;
    while (m < 0) {
      m += 1440;
      dayOffset -= 1;
    }
    while (m >= 1440) {
      m -= 1440;
      dayOffset += 1;
    }
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const prefix = dayOffset < 0 ? '前日 ' : (dayOffset > 0 ? '翌日 ' : '');
    return {
      time: `${hh}:${mm}`,
      label: `${prefix}${hh}:${mm}`,
      dayOffset,
      modMin: m
    };
  }

  function isLateNightMin(modMin) {
    return modMin >= 22 * 60 || modMin < 5 * 60;
  }

  /**
   * 終了時刻（空港到着目標分）から逆算して、各区間の具体的な発着時刻を割り当てる
   * legs: [{ mode, lineName, section, durationMin, transferAfterMin, cost }]
   */
  function buildBackwardTimeline(targetArrMin, legs) {
    let cursor = targetArrMin;
    const result = new Array(legs.length);
    for (let i = legs.length - 1; i >= 0; i--) {
      const leg = legs[i];
      if (i < legs.length - 1 && leg.transferAfterMin) {
        cursor -= leg.transferAfterMin;
      }
      const arrMin = cursor;
      const depMin = cursor - leg.durationMin;
      cursor = depMin;
      result[i] = {
        mode: leg.mode,
        lineName: leg.lineName,
        section: leg.section,
        durationMin: leg.durationMin,
        cost: leg.cost,
        depMin,
        arrMin,
        depLabel: formatMin(depMin).label,
        arrLabel: formatMin(arrMin).label
      };
    }
    return {
      timeline: result,
      homeDepMin: result[0].depMin,
      homeDepLabel: result[0].depLabel,
      airportArrLabel: result[result.length - 1].arrLabel,
      totalDurationMin: targetArrMin - result[0].depMin
    };
  }

  function checkPublicTransitFeasibility(reqArrMin, firstArrivalMin, lastArrivalMin) {
    if (reqArrMin < 15) {
      const prevDayMin = reqArrMin + 1440;
      if (prevDayMin >= firstArrivalMin && prevDayMin <= lastArrivalMin) {
        return {
          feasible: true,
          status: 'ok',
          statusLabel: '前日夜のダイヤで乗車可',
          note: '深夜便のため前日夜の通常ダイヤ（終電前）で余裕を持って空港へ到着できます。'
        };
      }
      return {
        feasible: false,
        status: 'ng',
        statusLabel: '終電後に到着が必要',
        note: '最終便に間に合わないため、早めの到着・前泊・定額タクシーをご検討ください。'
      };
    }

    if (reqArrMin >= firstArrivalMin && reqArrMin <= lastArrivalMin) {
      const margin = reqArrMin - firstArrivalMin;
      if (margin < 20) {
        return {
          feasible: true,
          status: 'tight',
          statusLabel: '始発でギリギリ乗車可',
          note: `野方駅04:44発の始発接続での到着目安は ${formatMin(firstArrivalMin).time} 頃です。遅延リスクに備え前泊やタクシーもご検討ください。`
        };
      }
      return {
        feasible: true,
        status: 'ok',
        statusLabel: '当日移動で乗車可',
        note: '野方駅からの通常ダイヤで余裕を持って間に合います。'
      };
    }

    if (reqArrMin < firstArrivalMin) {
      return {
        feasible: false,
        status: 'ng',
        statusLabel: '始発では間に合わない',
        note: `始発（野方04:44発）利用時の空港到着目安は ${formatMin(firstArrivalMin).time} 頃のため間に合いません。前泊または定額タクシーを利用してください。`
      };
    }

    return {
      feasible: false,
      status: 'ng',
      statusLabel: '終電・最終バス終了後',
      note: '最終便終了後のため定額タクシー等をご利用ください。'
    };
  }

  function evaluateAccessPlans(route, record) {
    const depMin = parseTimeToMin(record.depTime);
    const isIntl = route.category === 'international';
    const isNrt = route.origin === 'NRT';
    const isT3 = String(record.terminal || '').includes('第3');

    const airportBufferMin = isIntl ? 150 : 60;
    const t3WalkPenalty = (isNrt && isT3) ? 15 : 0;
    const reqAirportArrMin = depMin - airportBufferMin;
    const reqArrFmt = formatMin(reqAirportArrMin);

    const hndStationName = isT3 ? '羽田空港第3ターミナル駅' : '羽田空港第1・第2ターミナル駅';
    const nrtStationName = String(record.terminal || '').includes('第1') ? '成田空港駅（第1T）' : '空港第2ビル駅（第2T）';

    const plans = [];

    if (!isNrt) {
      // ==================== 羽田空港（HND）向けプラン ====================

      // 1. 電車最安（西武新宿線 → JR山手線 → 京急本線・空港線）
      {
        const built = buildBackwardTimeline(reqAirportArrMin, [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅（南口）', durationMin: 6, transferAfterMin: 3, cost: 0 },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 高田馬場', durationMin: 13, transferAfterMin: 6, cost: 189 },
          { mode: 'train', lineName: 'JR山手線（内回り・新宿/渋谷/品川方面）', section: '高田馬場 → 品川', durationMin: 23, transferAfterMin: 7, cost: 208 },
          { mode: 'train', lineName: '京急本線・空港線（エアポート快特/急行・羽田空港行）', section: `品川 → ${hndStationName}`, durationMin: 18, transferAfterMin: 0, cost: 327 }
        ]);
        const costItems = [
          { label: '西武新宿線（野方 → 高田馬場・IC）', amount: 189 },
          { label: 'JR山手線（高田馬場 → 品川・IC）', amount: 208 },
          { label: `京急本線・空港線（品川 → ${hndStationName}・IC）`, amount: 327 }
        ];
        const transitCost = 724;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 2, 24 * 60 + 10);
        plans.push({
          id: 'hnd-keikyu',
          name: '電車最安（西武新宿線 → JR山手線 → 京急線）',
          category: 'train',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.note,
          timeline: built.timeline,
          costItems,
          durationMin: built.totalDurationMin,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }

      // 2. 電車＋東京モノレール
      {
        const built = buildBackwardTimeline(reqAirportArrMin, [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅（南口）', durationMin: 6, transferAfterMin: 3, cost: 0 },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 高田馬場', durationMin: 13, transferAfterMin: 6, cost: 189 },
          { mode: 'train', lineName: 'JR山手線（内回り・新宿/品川/浜松町方面）', section: '高田馬場 → 浜松町', durationMin: 28, transferAfterMin: 6, cost: 208 },
          { mode: 'train', lineName: '東京モノレール羽田空港線（空港快速・羽田空港第2T行）', section: `浜松町 → 羽田空港${record.terminal}駅`, durationMin: 16, transferAfterMin: 0, cost: 519 }
        ]);
        const costItems = [
          { label: '西武新宿線（野方 → 高田馬場・IC）', amount: 189 },
          { label: 'JR山手線（高田馬場 → 浜松町・IC）', amount: 208 },
          { label: `東京モノレール（浜松町 → 羽田空港${record.terminal}・IC）`, amount: 519 }
        ];
        const transitCost = 916;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 8, 24 * 60 + 12);
        plans.push({
          id: 'hnd-monorail',
          name: '電車＋東京モノレール（浜松町経由）',
          category: 'train',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.note,
          timeline: built.timeline,
          costItems,
          durationMin: built.totalDurationMin,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }

      // 3. 西武新宿線＋新宿リムジンバス
      {
        const built = buildBackwardTimeline(reqAirportArrMin, [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅（南口）', durationMin: 6, transferAfterMin: 3, cost: 0 },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 西武新宿', durationMin: 16, transferAfterMin: 0, cost: 189 },
          { mode: 'walk', lineName: '徒歩（乗換・バス乗場移動）', section: '西武新宿駅 → 新宿駅西口 / バスタ新宿（乗場待機含む）', durationMin: 12, transferAfterMin: 3, cost: 0 },
          { mode: 'bus', lineName: '東京空港交通 リムジンバス（新宿〜羽田空港線・要予約推奨）', section: `新宿駅西口/バスタ新宿 → 羽田空港${record.terminal}`, durationMin: 45, transferAfterMin: 0, cost: 1400 }
        ]);
        const costItems = [
          { label: '西武新宿線（野方 → 西武新宿・IC）', amount: 189 },
          { label: '空港リムジンバス（新宿 → 羽田空港）', amount: 1400 }
        ];
        const transitCost = 1589;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 15, 22 * 60 + 45);
        plans.push({
          id: 'hnd-bus',
          name: '西武新宿線＋新宿リムジンバス',
          category: 'bus',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible ? '新宿から着席でターミナル出発階へ直行でき、スーツケースもトランク預けで快適です。' : check.note,
          timeline: built.timeline,
          costItems,
          durationMin: built.totalDurationMin,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }

      // 4. 羽田空港周辺 前泊＋電車
      {
        const morningDep = formatMin(reqAirportArrMin - 15);
        const timeline = [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅', durationMin: 6, cost: 0, depLabel: '前日 20:00', arrLabel: '前日 20:06' },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 高田馬場', durationMin: 13, cost: 189, depLabel: '前日 20:09', arrLabel: '前日 20:22' },
          { mode: 'train', lineName: 'JR山手線（内回り・品川方面）', section: '高田馬場 → 品川', durationMin: 23, cost: 208, depLabel: '前日 20:28', arrLabel: '前日 20:51' },
          { mode: 'train', lineName: '京急本線・空港線（エアポート急行・羽田空港行）', section: `品川 → ${hndStationName} / 京急蒲田周辺`, durationMin: 18, cost: 327, depLabel: '前日 20:58', arrLabel: '前日 21:16' },
          { mode: 'hotel', lineName: '空港直結・周辺ホテル前泊（ファーストキャビン羽田T1等）', section: 'チェックイン・就寝（1泊目安）', durationMin: 420, cost: 8500, depLabel: '前日 21:30', arrLabel: morningDep.label },
          { mode: 'walk', lineName: '徒歩またはターミナル間無料連絡バス', section: `宿泊先 → 羽田空港${record.terminal} 出発ロビー`, durationMin: 15, cost: 0, depLabel: morningDep.label, arrLabel: reqArrFmt.label }
        ];
        const costItems = [
          { label: '西武新宿線（野方 → 高田馬場・IC）', amount: 189 },
          { label: 'JR山手線（高田馬場 → 品川・IC）', amount: 208 },
          { label: '京急本線・空港線（品川 → 羽田空港・IC）', amount: 327 },
          { label: '前泊宿泊費（ファーストキャビン羽田T1 / 周辺ホテル目安）', amount: 8500 }
        ];
        const transitCost = 724;
        const hotelCost = 8500;
        plans.push({
          id: 'hnd-hotel',
          name: '羽田空港周辺 前泊＋電車',
          category: 'hotel',
          feasible: true,
          status: 'ok',
          statusLabel: '早朝便でも余裕で乗車可',
          note: '前日夜に電車で移動し、ファーストキャビン羽田T1や天空橋・京急蒲田周辺ホテルに前泊。定額タクシーより安く睡眠も確保できます。',
          timeline,
          costItems,
          durationMin: 76,
          homeDepLabel: '前日 20:00頃',
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost,
          accessTotal: transitCost + hotelCost,
          grandTotal: record.price + transitCost + hotelCost
        });
      }

      // 5. 中野区 羽田空港定額タクシー
      {
        const estDep = formatMin(reqAirportArrMin - 45);
        const lateNight = isLateNightMin(estDep.modMin);
        const duration = lateNight ? 38 : 50;
        const built = buildBackwardTimeline(reqAirportArrMin, [
          {
            mode: 'taxi',
            lineName: `中野区 羽田空港定額タクシー（日本交通・km・東京無線等 / 要事前予約）`,
            section: `中野区若宮1-25-10 自宅前 → 環七・首都高速経由 → 羽田空港${record.terminal}出発ロビー`,
            durationMin: duration,
            transferAfterMin: 0,
            cost: (lateNight ? 11700 : 9900) + 1100
          }
        ]);
        const baseFare = lateNight ? 11700 : 9900;
        const toll = 1100;
        const transitCost = baseFare + toll;
        const costItems = [
          { label: `中野区 羽田空港定額運賃（${lateNight ? '深夜早朝 22:00〜5:00割増' : '通常 5:00〜22:00'}）`, amount: baseFare },
          { label: '首都高速道路 通行料（ETC目安・実費）', amount: toll }
        ];
        plans.push({
          id: 'hnd-taxi',
          name: `中野区 羽田定額タクシー${lateNight ? '（深夜早朝割増）' : '（通常時間帯）'}`,
          category: 'taxi',
          feasible: true,
          status: 'ok',
          statusLabel: '24時間ドアツードア対応',
          note: '自宅前から乗換なしで出発ロビー直結（乗車1時間前までに要予約）。2〜3人で乗車すれば1人あたり大幅割安になります。',
          timeline: built.timeline,
          costItems,
          durationMin: duration,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }
    } else {
      // ==================== 成田空港（NRT）向けプラン ====================

      // 1. 電車最安（西武新宿線 → JR山手線 → 京成成田スカイアクセス線 アクセス特急）
      {
        const legs = [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅（南口）', durationMin: 6, transferAfterMin: 3, cost: 0 },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 高田馬場', durationMin: 13, transferAfterMin: 6, cost: 189 },
          { mode: 'train', lineName: 'JR山手線（外回り・池袋/上野方面）', section: '高田馬場 → 日暮里', durationMin: 14, transferAfterMin: 8, cost: 178 },
          { mode: 'train', lineName: '京成成田スカイアクセス線（アクセス特急・成田空港行）', section: `日暮里 → ${nrtStationName}`, durationMin: 62, transferAfterMin: 0, cost: 1299 }
        ];
        if (isT3) {
          legs.push({ mode: 'walk', lineName: '徒歩（連絡通路）または無料連絡バス', section: '空港第2ビル駅 → 成田空港 第3ターミナル', durationMin: 15, transferAfterMin: 0, cost: 0 });
        }
        const built = buildBackwardTimeline(reqAirportArrMin, legs);
        const costItems = [
          { label: '西武新宿線（野方 → 高田馬場・IC）', amount: 189 },
          { label: 'JR山手線（高田馬場 → 日暮里・IC）', amount: 178 },
          { label: `京成成田スカイアクセス線 アクセス特急（日暮里 → 成田空港・IC）`, amount: 1299 }
        ];
        const transitCost = 1666;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 48 + t3WalkPenalty, 23 * 60 + 45);
        plans.push({
          id: 'nrt-keisei',
          name: '電車最安（西武線 → JR山手線 → 京成アクセス特急）',
          category: 'train',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible
            ? '特急料金不要の最安電車ルートです。京成本線特急（所要+15分）を使うとさらに228円節約（計1,438円）できます。'
            : check.note,
          timeline: built.timeline,
          costItems,
          durationMin: built.totalDurationMin,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }

      // 2. 東京駅経由 エアポートバスTYO-NRT
      {
        const busDep = formatMin(reqAirportArrMin - 72);
        const isEarlyBus = busDep.modMin < 5 * 60 || busDep.modMin >= 23 * 60;
        const busFare = isEarlyBus ? 3000 : 1500;
        const built = buildBackwardTimeline(reqAirportArrMin, [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅（南口）', durationMin: 6, transferAfterMin: 3, cost: 0 },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 高田馬場', durationMin: 13, transferAfterMin: 5, cost: 189 },
          { mode: 'train', lineName: 'JR山手線（内回り）→ 新宿乗換 → JR中央線快速（東京行）', section: '高田馬場 → 新宿 → 東京駅', durationMin: 22, transferAfterMin: 0, cost: 208 },
          { mode: 'walk', lineName: '徒歩（バス乗場移動・乗車待機）', section: '東京駅ホーム → 八重洲南口 JR高速バス7・8番乗場', durationMin: 10, transferAfterMin: 3, cost: 0 },
          { mode: 'bus', lineName: `エアポートバスTYO-NRT（${isEarlyBus ? '深夜早朝便' : '通常便'}・成田空港行）`, section: `東京駅八重洲南口 → 成田空港${record.terminal}直結`, durationMin: 68, transferAfterMin: 0, cost: busFare }
        ]);
        const costItems = [
          { label: '西武新宿線（野方 → 高田馬場・IC）', amount: 189 },
          { label: 'JR線（高田馬場 → 東京・IC）', amount: 208 },
          { label: `エアポートバスTYO-NRT（東京駅 → 成田空港${isEarlyBus ? '・深夜早朝' : ''}）`, amount: busFare }
        ];
        const transitCost = 189 + 208 + busFare;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 7 * 60 + 10, 22 * 60 + 30);
        plans.push({
          id: 'nrt-tyo-bus',
          name: '東京駅経由 エアポートバスTYO-NRT',
          category: 'bus',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible
            ? '東京駅八重洲南口から1,500円で各ターミナル直結。特に第3ターミナル発LCCでも徒歩移動ゼロで到着できる人気ルートです。'
            : check.note,
          timeline: built.timeline,
          costItems,
          durationMin: built.totalDurationMin,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }

      // 3. 京成スカイライナー（最速・全席指定）
      {
        const legs = [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅（南口）', durationMin: 6, transferAfterMin: 3, cost: 0 },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 高田馬場', durationMin: 13, transferAfterMin: 6, cost: 189 },
          { mode: 'train', lineName: 'JR山手線（外回り・池袋/上野方面）', section: '高田馬場 → 日暮里', durationMin: 14, transferAfterMin: 9, cost: 178 },
          { mode: 'train', lineName: '京成スカイライナー（全席指定・成田空港行）', section: `日暮里 → ${nrtStationName}`, durationMin: 38, transferAfterMin: 0, cost: 2580 }
        ];
        if (isT3) {
          legs.push({ mode: 'walk', lineName: '徒歩（連絡通路）または無料連絡バス', section: '空港第2ビル駅 → 成田空港 第3ターミナル', durationMin: 15, transferAfterMin: 0, cost: 0 });
        }
        const built = buildBackwardTimeline(reqAirportArrMin, legs);
        const costItems = [
          { label: '西武新宿線（野方 → 高田馬場・IC）', amount: 189 },
          { label: 'JR山手線（高田馬場 → 日暮里・IC）', amount: 178 },
          { label: '京成スカイライナー（乗車券1,280円＋特急券1,300円）', amount: 2580 }
        ];
        const transitCost = 2947;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 24 + t3WalkPenalty, 23 * 60 + 10);
        plans.push({
          id: 'nrt-skyliner',
          name: '京成スカイライナー（日暮里経由・最速指定席）',
          category: 'train',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible
            ? '日暮里〜成田空港を最速36分！渋滞リスクゼロで早朝・時間厳守の国際線に最も安心です（※2027年3月13日より特急券+200円改定予定）。'
            : check.note,
          timeline: built.timeline,
          costItems,
          durationMin: built.totalDurationMin,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }

      // 4. 西武新宿線＋新宿リムジンバス
      {
        const built = buildBackwardTimeline(reqAirportArrMin, [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅（南口）', durationMin: 6, transferAfterMin: 3, cost: 0 },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 西武新宿', durationMin: 16, transferAfterMin: 0, cost: 189 },
          { mode: 'walk', lineName: '徒歩（乗換・バス乗場移動）', section: '西武新宿駅 → バスタ新宿 4F乗場（待機含む）', durationMin: 14, transferAfterMin: 3, cost: 0 },
          { mode: 'bus', lineName: '東京空港交通 リムジンバス（新宿〜成田空港線・要事前予約）', section: `バスタ新宿 → 成田空港${record.terminal}直結`, durationMin: 95, transferAfterMin: 0, cost: 3600 }
        ]);
        const costItems = [
          { label: '西武新宿線（野方 → 西武新宿・IC）', amount: 189 },
          { label: '空港リムジンバス（バスタ新宿 → 成田空港）', amount: 3600 }
        ];
        const transitCost = 3789;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 7 * 60 + 50, 21 * 60 + 30);
        plans.push({
          id: 'nrt-limousine',
          name: '西武新宿線＋新宿リムジンバス（乗換最小）',
          category: 'bus',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible ? '新宿から各ターミナル出発階へ直行（事前予約必須）。大きなスーツケースがある海外旅行に便利です。' : check.note,
          timeline: built.timeline,
          costItems,
          durationMin: built.totalDurationMin,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }

      // 5. 成田空港 前泊＋電車
      {
        const morningDep = formatMin(reqAirportArrMin - (isT3 ? 15 : 10));
        const timeline = [
          { mode: 'walk', lineName: '徒歩', section: '中野区若宮1-25-10 → 野方駅', durationMin: 6, cost: 0, depLabel: '前日 19:20', arrLabel: '前日 19:26' },
          { mode: 'train', lineName: '西武新宿線（各駅停車・西武新宿行）', section: '野方 → 高田馬場', durationMin: 13, cost: 189, depLabel: '前日 19:30', arrLabel: '前日 19:43' },
          { mode: 'train', lineName: 'JR山手線（外回り・池袋/上野方面）', section: '高田馬場 → 日暮里', durationMin: 14, cost: 178, depLabel: '前日 19:49', arrLabel: '前日 20:03' },
          { mode: 'train', lineName: '京成成田スカイアクセス線（アクセス特急・成田空港行）', section: '日暮里 → 空港第2ビル駅', durationMin: 62, cost: 1299, depLabel: '前日 20:11', arrLabel: '前日 21:13' },
          { mode: 'hotel', lineName: '成田空港前泊（ナインアワーズ成田空港 / 東横INN成田等）', section: '第2ターミナル直結カプセル等で就寝（1泊目安）', durationMin: 450, cost: 6500, depLabel: '前日 21:25', arrLabel: morningDep.label },
          { mode: 'walk', lineName: isT3 ? '徒歩（連絡通路）または無料連絡バス' : '徒歩または無料ターミナル連絡バス', section: `宿泊先 → 成田空港${record.terminal} 出発ロビー`, durationMin: isT3 ? 15 : 10, cost: 0, depLabel: morningDep.label, arrLabel: reqArrFmt.label }
        ];
        const costItems = [
          { label: '西武新宿線（野方 → 高田馬場・IC）', amount: 189 },
          { label: 'JR山手線（高田馬場 → 日暮里・IC）', amount: 178 },
          { label: '京成成田スカイアクセス線 アクセス特急（日暮里 → 成田空港）', amount: 1299 },
          { label: '前泊宿泊費（ナインアワーズ成田空港等 1泊目安）', amount: 6500 }
        ];
        const transitCost = 1666;
        const hotelCost = 6500;
        plans.push({
          id: 'nrt-hotel',
          name: '成田空港 前泊（ナインアワーズ等）＋電車',
          category: 'hotel',
          feasible: true,
          status: 'ok',
          statusLabel: '早朝便に最適・大幅節約',
          note: '前日夜に京成線で成田空港へ移動し、第2ターミナル直結のナインアワーズ成田空港等に前泊。定額タクシーより約3万円安く確実です。',
          timeline,
          costItems,
          durationMin: 115,
          homeDepLabel: '前日 19:20頃',
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost,
          accessTotal: transitCost + hotelCost,
          grandTotal: record.price + transitCost + hotelCost
        });
      }

      // 6. 中野区 成田空港定額タクシー
      {
        const estDep = formatMin(reqAirportArrMin - 95);
        const lateNight = isLateNightMin(estDep.modMin);
        const duration = lateNight ? 80 : 100;
        const built = buildBackwardTimeline(reqAirportArrMin, [
          {
            mode: 'taxi',
            lineName: '中野区 成田空港定額タクシー（Dゾーン / 日本交通・km・東京無線等 / 要事前予約）',
            section: `中野区若宮1-25-10 自宅前 → 首都高・東関東自動車道経由 → 成田空港${record.terminal}出発ロビー`,
            durationMin: duration,
            transferAfterMin: 0,
            cost: (lateNight ? 36000 : 30000) + 3500
          }
        ]);
        const baseFare = lateNight ? 36000 : 30000;
        const toll = 3500;
        const transitCost = baseFare + toll;
        const costItems = [
          { label: `中野区 成田空港定額運賃（Dゾーン・${lateNight ? '深夜早朝 22:00〜5:00割増' : '通常 5:00〜22:00'}）`, amount: baseFare },
          { label: '首都高・東関東自動車道 通行料（ETC目安・実費）', amount: toll }
        ];
        plans.push({
          id: 'nrt-taxi',
          name: `中野区 成田定額タクシー${lateNight ? '（深夜早朝割増）' : '（通常時間帯）'}`,
          category: 'taxi',
          feasible: true,
          status: 'ok',
          statusLabel: '24時間ドアツードア対応',
          note: '中野区は成田定額タクシーDゾーン対象（事前予約必須）。高額ですが3〜4名のグループや大荷物時は1人あたり割安になります。',
          timeline: built.timeline,
          costItems,
          durationMin: duration,
          homeDepLabel: built.homeDepLabel,
          airportArrLabel: built.airportArrLabel,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost
        });
      }
    }

    // 空港までの総費用（accessTotal）で実行可能な最安プランを選出
    const feasiblePlans = plans.filter(p => p.feasible);
    const bestPlan = [...feasiblePlans].sort((a, b) => a.accessTotal - b.accessTotal)[0] || plans[0];
    const hasSameDayPublic = plans.some(p => (p.category === 'train' || p.category === 'bus') && p.feasible);

    const orderedPlans = [
      ...plans.filter(p => p.feasible).sort((a, b) => a.accessTotal - b.accessTotal),
      ...plans.filter(p => !p.feasible).sort((a, b) => a.accessTotal - b.accessTotal)
    ];

    return {
      originAddress: ORIGIN_ADDRESS,
      nearestStation: NEAREST_STATION,
      airportBufferMin,
      reqAirportArrLabel: reqArrFmt.label,
      hasSameDayPublic,
      bestPlan,
      plans: orderedPlans
    };
  }

  global.TRANSPORT_ENGINE = {
    ORIGIN_ADDRESS,
    NEAREST_STATION,
    evaluateAccessPlans,
    parseTimeToMin,
    formatMin
  };
})(window);
