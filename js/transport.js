/**
 * 東京都中野区若宮1-25-10 発 → 羽田空港(HND) / 成田空港(NRT)
 * 交通手段（電車・バス・前泊・定額タクシー）可否判定 & 片道総費用シミュレーター
 */
(function (global) {
  'use strict';

  const ORIGIN_ADDRESS = '東京都中野区若宮1-25-10';
  const NEAREST_STATION = '西武新宿線「野方駅」（徒歩約6分）／「都立家政駅」（徒歩約9分）';

  // "HH:MM" -> 0..1439 分
  function parseTimeToMin(hhmm) {
    const parts = String(hhmm || '09:00').split(':');
    const h = parseInt(parts[0], 10) || 0;
    const m = parseInt(parts[1], 10) || 0;
    return h * 60 + m;
  }

  // 分（負数や1440以上も対応） -> { label: "HH:MM", dayOffset: -1 | 0 | 1 }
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

  // 指定の時刻（0..1439）が深夜早朝タクシー割増帯（22:00〜04:59）か判定
  function isLateNightMin(modMin) {
    return modMin >= 22 * 60 || modMin < 5 * 60;
  }

  // 公共交通機関が「希望到着時刻（flight当日基準の分、前日なら負値）」に間に合うか判定
  // firstArrivalMin: 当日始発での空港到着分（例: 06:02 -> 362）
  // lastArrivalMin: 前日/当日終電での空港到着分（例: 24:10 -> 1450）
  function checkPublicTransitFeasibility(reqArrMin, firstArrivalMin, lastArrivalMin) {
    // ケース1: 深夜便（例: 00:20発や01:55発）で、必要到着が前日夜（reqArrMin < 0、または 0:00〜0:10付近）
    // 前日のダイヤ基準に換算: reqArrPrevDay = reqArrMin + 1440
    if (reqArrMin < 15) {
      const prevDayMin = reqArrMin + 1440;
      if (prevDayMin >= firstArrivalMin && prevDayMin <= lastArrivalMin) {
        return {
          feasible: true,
          status: 'ok',
          statusLabel: '前日夜の電車/バスで乗車可',
          note: '深夜便のため前日夜の通常ダイヤ（終電前）で余裕を持って空港へ到着できます。'
        };
      }
      return {
        feasible: false,
        status: 'ng',
        statusLabel: '終電後に到着が必要',
        note: '終電に間に合わないため、早めの到着（空港待機）・前泊・定額タクシーをご検討ください。'
      };
    }

    // ケース2: 当日朝〜夜着（reqArrMin >= 15）
    if (reqArrMin >= firstArrivalMin && reqArrMin <= lastArrivalMin) {
      const margin = reqArrMin - firstArrivalMin;
      if (margin < 20) {
        return {
          feasible: true,
          status: 'tight',
          statusLabel: '始発でギリギリ乗車可',
          note: `野方駅4:44発の始発接続で到着目安は ${formatMin(firstArrivalMin).time} 頃です。遅延リスクに備え前泊やタクシーも比較してください。`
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
        note: `始発での空港到着目安（${formatMin(firstArrivalMin).time}頃）より前の到着が必要です。前泊または定額タクシーを利用してください。`
      };
    }

    return {
      feasible: false,
      status: 'ng',
      statusLabel: '終電・最終バス終了後',
      note: '最終便に間に合わないため定額タクシー等が必要です。'
    };
  }

  /**
   * 特定の便に対する中野区若宮1-25-10からの全アクセス手段・総費用を計算
   * @param {Object} route 路線オブジェクト
   * @param {Object} record 便レコード（price, depTime, arrTime, terminal, airline, ...）
   */
  function evaluateAccessPlans(route, record) {
    const depMin = parseTimeToMin(record.depTime);
    const isIntl = route.category === 'international';
    const isNrt = route.origin === 'NRT';
    const isT3 = String(record.terminal || '').includes('第3');

    // 空港到着推奨マージン（分）：国内60分 / 国際150分
    const airportBufferMin = isIntl ? 150 : 60;
    // 成田T3に電車で行く場合はT2駅から連絡通路徒歩15分を追加考慮
    const t3WalkPenalty = (isNrt && isT3) ? 15 : 0;

    const reqAirportArrMin = depMin - airportBufferMin;
    const reqArrFmt = formatMin(reqAirportArrMin);

    const plans = [];

    if (!isNrt) {
      // ==================== 羽田空港（HND）向けプラン ====================

      // 1. 電車最安（西武新宿線＋山手線＋京急線）
      {
        const duration = 76;
        const transitCost = 724; // 西武189 + JR208 + 京急327
        const hotelCost = 0;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 2, 24 * 60 + 10);
        const homeDep = formatMin(reqAirportArrMin - duration);
        plans.push({
          id: 'hnd-keikyu',
          name: '電車最安（西武線＋山手線＋京急）',
          category: 'train',
          icon: 'train',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.note,
          routeSteps: [
            '中野区若宮1-25-10 → 徒歩6分 → 野方駅（西武新宿線）',
            '野方 → 高田馬場（約13分 / 189円）',
            '高田馬場 → 品川（JR山手線・約23分 / 208円）',
            `品川 → 羽田空港${record.terminal}（京急エアポート快特/急行・約15〜22分 / 327円）`
          ],
          durationMin: duration,
          homeDepLabel: homeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost,
          accessTotal: transitCost + hotelCost,
          grandTotal: record.price + transitCost + hotelCost,
          costBreakdown: `電車 724円（西武189 + JR208 + 京急327）`
        });
      }

      // 2. 電車＋東京モノレール
      {
        const duration = 79;
        const transitCost = 916; // 西武189 + JR208 + モノレール519
        const hotelCost = 0;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 8, 24 * 60 + 12);
        const homeDep = formatMin(reqAirportArrMin - duration);
        plans.push({
          id: 'hnd-monorail',
          name: '電車＋東京モノレール',
          category: 'train',
          icon: 'train',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.note,
          routeSteps: [
            '中野区若宮1-25-10 → 徒歩6分 → 野方駅（西武新宿線）',
            '野方 → 高田馬場 → 浜松町（JR山手線 / 189円＋208円）',
            `浜松町 → 羽田空港${record.terminal}（東京モノレール空港快速・約13〜18分 / 519円）`
          ],
          durationMin: duration,
          homeDepLabel: homeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost,
          accessTotal: transitCost + hotelCost,
          grandTotal: record.price + transitCost + hotelCost,
          costBreakdown: `電車 916円（西武189 + JR208 + モノレール519）`
        });
      }

      // 3. 新宿リムジンバス
      {
        const duration = 85;
        const transitCost = 1589; // 西武189 + バス1,400
        const hotelCost = 0;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 15, 22 * 60 + 45);
        const homeDep = formatMin(reqAirportArrMin - duration);
        plans.push({
          id: 'hnd-bus',
          name: '西武線＋新宿リムジンバス',
          category: 'bus',
          icon: 'bus',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible ? '新宿から座席確保で直行でき、スーツケースもトランク預けで快適です（要予約推奨）。' : check.note,
          routeSteps: [
            '中野区若宮1-25-10 → 徒歩6分 → 野方駅 → 西武新宿駅（約16分 / 189円）',
            '西武新宿駅 → 徒歩8分 → バスタ新宿 または 新宿駅西口',
            `新宿 → 羽田空港${record.terminal}（リムジンバス・約40〜55分 / 1,400円）`
          ],
          durationMin: duration,
          homeDepLabel: homeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost,
          accessTotal: transitCost + hotelCost,
          grandTotal: record.price + transitCost + hotelCost,
          costBreakdown: `電車 189円 ＋ リムジンバス 1,400円`
        });
      }

      // 4. 前泊＋電車（羽田空港直結カプセル / 周辺ホテル）
      {
        const transitCost = 724;
        const hotelCost = 8500;
        plans.push({
          id: 'hnd-hotel',
          name: '羽田空港周辺 前泊＋電車',
          category: 'hotel',
          icon: 'hotel',
          feasible: true,
          status: 'ok',
          statusLabel: '早朝便でも余裕で乗車可',
          note: '前日夜に電車で移動し、ファーストキャビン羽田T1または京急蒲田・天空橋周辺ホテルに前泊。定額タクシーより安く睡眠も確保できます。',
          routeSteps: [
            '【前日夜】中野区若宮1-25-10 → 野方 → 高田馬場 → 品川 → 羽田空港/京急蒲田（約76分 / 724円）',
            '【前泊】ファーストキャビン羽田T1 または 周辺ビジネスホテル（目安 8,500円/泊）',
            `【当日朝】徒歩または京急1駅（5〜15分）で${record.terminal}へ余裕を持って移動`
          ],
          durationMin: 15,
          homeDepLabel: '前日夜（20:00〜22:00頃発）',
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost,
          accessTotal: transitCost + hotelCost,
          grandTotal: record.price + transitCost + hotelCost,
          costBreakdown: `前日電車 724円 ＋ 宿泊費目安 8,500円`
        });
      }

      // 5. 中野区 羽田空港定額タクシー
      {
        const homeDepMinRaw = reqAirportArrMin - 45;
        const homeDep = formatMin(homeDepMinRaw);
        const lateNight = isLateNightMin(homeDep.modMin);
        const duration = lateNight ? 38 : 50;
        const adjustedHomeDep = formatMin(reqAirportArrMin - duration);
        const baseFare = lateNight ? 11700 : 9900;
        const toll = 1100;
        const transitCost = baseFare + toll;
        plans.push({
          id: 'hnd-taxi',
          name: `中野区 羽田定額タクシー${lateNight ? '（深夜早朝割増）' : '（通常時間帯）'}`,
          category: 'taxi',
          icon: 'taxi',
          feasible: true,
          status: 'ok',
          statusLabel: '24時間ドアツードア対応',
          note: '中野区は羽田空港定額タクシー対象エリアです。自宅前から乗り換えなしで出発ロビー直結（乗車1時間前までに事前予約必須）。',
          routeSteps: [
            '中野区若宮1-25-10 自宅前より予約済み定額タクシーに乗車',
            `環七・首都高速経由 → 羽田空港${record.terminal}出発ロビー前（約${duration}分）`,
            '※ 2〜3名で相乗りする場合は1人あたり割安になります'
          ],
          durationMin: duration,
          homeDepLabel: adjustedHomeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost,
          costBreakdown: `定額運賃 ${baseFare.toLocaleString()}円 ＋ 首都高通行料目安 ${toll.toLocaleString()}円`
        });
      }
    } else {
      // ==================== 成田空港（NRT）向けプラン ====================

      // 1. 京成アクセス特急（電車最安・コスパ）
      {
        const duration = 115 + t3WalkPenalty;
        const transitCost = 1666; // 西武189 + JR178 + 京成アクセス特急1299
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 48 + t3WalkPenalty, 23 * 60 + 45);
        const homeDep = formatMin(reqAirportArrMin - duration);
        plans.push({
          id: 'nrt-keisei',
          name: '電車最安（西武線＋山手線＋京成アクセス特急）',
          category: 'train',
          icon: 'train',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible
            ? (isT3 ? '成田空港第2ビル駅から第3ターミナルまで連絡通路を徒歩約15分（無料連絡バスあり）かかります。京成本線特急ならさらに約230円節約可能です。' : '特急料金不要で最も安い電車ルートです。京成本線特急ならさらに約230円節約できます。')
            : check.note,
          routeSteps: [
            '中野区若宮1-25-10 → 徒歩6分 → 野方駅 → 高田馬場 → 日暮里（西武189円＋JR178円）',
            '日暮里 → 成田空港（京成アクセス特急・約62分 / 1,299円）',
            isT3 ? '空港第2ビル駅 → 連絡通路徒歩15分（または無料バス）→ 第3ターミナル' : `${record.terminal}駅直結`
          ],
          durationMin: duration,
          homeDepLabel: homeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost,
          costBreakdown: `電車 1,666円（西武189 + JR178 + 京成1,299）`
        });
      }

      // 2. 東京駅経由 エアポートバスTYO-NRT
      {
        const duration = 120;
        const homeDep = formatMin(reqAirportArrMin - duration);
        const busDep = formatMin(reqAirportArrMin - 75);
        const isEarlyBus = busDep.modMin < 5 * 60 || busDep.modMin >= 23 * 60;
        const busFare = isEarlyBus ? 3000 : 1500;
        const transitCost = 189 + 178 + busFare;
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 7 * 60 + 10, 22 * 60 + 30);
        plans.push({
          id: 'nrt-tyo-bus',
          name: '東京駅経由 エアポートバスTYO-NRT',
          category: 'bus',
          icon: 'bus',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible
            ? '東京駅八重洲南口から1,500円で各ターミナル直結。特に第3ターミナル発LCCでも歩かず到着できるのが強みです。'
            : check.note,
          routeSteps: [
            '中野区若宮1-25-10 → 野方駅 → 高田馬場 → 東京駅（西武189円＋JR178円 / 約40分）',
            `東京駅八重洲南口 → 成田空港${record.terminal}（エアポートバスTYO-NRT・約65〜75分 / ${busFare.toLocaleString()}円）`,
            '※ 高円寺駅までバス→JR中央線快速で東京駅へ出るルートも便利です'
          ],
          durationMin: duration,
          homeDepLabel: homeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost,
          costBreakdown: `電車 367円 ＋ TYO-NRTバス ${busFare.toLocaleString()}円`
        });
      }

      // 3. 京成スカイライナー
      {
        const duration = 90 + t3WalkPenalty;
        const transitCost = 2947; // 西武189 + JR178 + スカイライナー2580 (2027/3/13以降は+200円予定)
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 6 * 60 + 24 + t3WalkPenalty, 23 * 60 + 10);
        const homeDep = formatMin(reqAirportArrMin - duration);
        plans.push({
          id: 'nrt-skyliner',
          name: '京成スカイライナー（最速・全席指定）',
          category: 'train',
          icon: 'train',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible
            ? '日暮里〜成田空港を最速36分！渋滞リスクゼロで早朝便にも最も強い電車ルートです（※2027年3月13日より特急料金+200円改定予定）。'
            : check.note,
          routeSteps: [
            '中野区若宮1-25-10 → 徒歩6分 → 野方駅 → 高田馬場 → 日暮里（西武189円＋JR178円）',
            '日暮里 → 成田空港（京成スカイライナー・最速36分 / 2,580円・全席指定）',
            isT3 ? '空港第2ビル駅 → 連絡通路徒歩15分（または無料バス）→ 第3ターミナル' : `${record.terminal}駅直結`
          ],
          durationMin: duration,
          homeDepLabel: homeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost,
          costBreakdown: `電車 367円 ＋ スカイライナー 2,580円`
        });
      }

      // 4. 新宿リムジンバス
      {
        const duration = 130;
        const transitCost = 3789; // 西武189 + バス3600
        const check = checkPublicTransitFeasibility(reqAirportArrMin, 7 * 60 + 50, 21 * 60 + 30);
        const homeDep = formatMin(reqAirportArrMin - duration);
        plans.push({
          id: 'nrt-limousine',
          name: '西武線＋新宿リムジンバス',
          category: 'bus',
          icon: 'bus',
          feasible: check.feasible,
          status: check.status,
          statusLabel: check.statusLabel,
          note: check.feasible ? '新宿から乗り換えなしで各ターミナル玄関まで直行（事前予約必須）。大きなスーツケースがある旅行に便利です。' : check.note,
          routeSteps: [
            '中野区若宮1-25-10 → 野方駅 → 西武新宿駅（189円）→ 徒歩8分 → バスタ新宿',
            `バスタ新宿 → 成田空港${record.terminal}（リムジンバス・約90〜110分 / 3,600円）`
          ],
          durationMin: duration,
          homeDepLabel: homeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost,
          costBreakdown: `電車 189円 ＋ リムジンバス 3,600円`
        });
      }

      // 5. 前泊＋電車（ナインアワーズ成田空港 / 東横INN成田）
      {
        const transitCost = 1666;
        const hotelCost = 6500;
        plans.push({
          id: 'nrt-hotel',
          name: '成田空港 前泊（ナインアワーズ等）＋電車',
          category: 'hotel',
          icon: 'hotel',
          feasible: true,
          status: 'ok',
          statusLabel: '早朝LCC便に最適・大幅節約',
          note: '前日夜に京成線で成田空港へ移動し、第2ターミナル直結の「ナインアワーズ成田空港」や周辺ホテルに前泊。定額タクシーより約3万円も安く確実です！',
          routeSteps: [
            '【前日夜】中野区若宮1-25-10 → 野方 → 日暮里 → 成田空港（京成アクセス特急・約115分 / 1,666円）',
            '【前泊】ナインアワーズ成田空港（第2T直結・目安 6,500円/泊）または東横INN成田空港',
            `【当日朝】徒歩または無料ターミナル連絡バスで${record.terminal}へ（約5〜15分）`
          ],
          durationMin: 15,
          homeDepLabel: '前日夜（19:00〜21:00頃発）',
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost,
          accessTotal: transitCost + hotelCost,
          grandTotal: record.price + transitCost + hotelCost,
          costBreakdown: `前日電車 1,666円 ＋ 宿泊費目安 6,500円`
        });
      }

      // 6. 中野区 成田空港定額タクシー
      {
        const homeDepMinRaw = reqAirportArrMin - 95;
        const homeDep = formatMin(homeDepMinRaw);
        const lateNight = isLateNightMin(homeDep.modMin);
        const duration = lateNight ? 80 : 100;
        const adjustedHomeDep = formatMin(reqAirportArrMin - duration);
        const baseFare = lateNight ? 36000 : 30000;
        const toll = 3500;
        const transitCost = baseFare + toll;
        plans.push({
          id: 'nrt-taxi',
          name: `中野区 成田定額タクシー${lateNight ? '（深夜早朝割増）' : '（通常時間帯）'}`,
          category: 'taxi',
          icon: 'taxi',
          feasible: true,
          status: 'ok',
          statusLabel: '24時間ドアツードア対応',
          note: '中野区は成田定額タクシー「Dゾーン」対象です。費用は高額ですが、3〜4名のグループ・家族旅行や大量の荷物がある場合は1人あたり割安になります（事前予約必須）。',
          routeSteps: [
            '中野区若宮1-25-10 自宅前より予約済み成田定額タクシーに乗車',
            `首都高・京葉道路/東関東自動車道経由 → 成田空港${record.terminal}出発ロビー前（約${duration}分）`
          ],
          durationMin: duration,
          homeDepLabel: adjustedHomeDep.label,
          airportArrLabel: reqArrFmt.label,
          transitCost,
          hotelCost: 0,
          accessTotal: transitCost,
          grandTotal: record.price + transitCost,
          costBreakdown: `定額運賃 ${baseFare.toLocaleString()}円 ＋ 高速通行料目安 ${toll.toLocaleString()}円`
        });
      }
    }

    // 実行可能プランのうち最安総費用のプランを特定
    const feasiblePlans = plans.filter(p => p.feasible);
    const sortedFeasible = [...feasiblePlans].sort((a, b) => a.grandTotal - b.grandTotal);
    const bestPlan = sortedFeasible[0] || plans[0];

    // 公共交通機関（当日移動）で間に合うプランがあるか
    const hasSameDayPublic = plans.some(p => (p.category === 'train' || p.category === 'bus') && p.feasible);

    // 表示順: 実行可能プランを総費用安い順 → 不可プランを後ろに
    const orderedPlans = [
      ...plans.filter(p => p.feasible).sort((a, b) => a.grandTotal - b.grandTotal),
      ...plans.filter(p => !p.feasible).sort((a, b) => a.grandTotal - b.grandTotal)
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
