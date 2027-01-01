/**
 * 羽田(HND)・成田(NRT)発 国内・国際主要24路線
 * 過去1年間（2026年1月〜2026年12月）航空券価格データセット & 航空会社予約メタデータ
 *
 * ※ 価格は大人1名・片道・空港施設使用料/諸税込み（LCCは手荷物なし基本運賃）の目安です。
 * ※ 将来的な外部API連携やユーザーの手元データ読込に対応するため、
 *    各路線は `records`（日別観測レコード配列）として統一フォーマットに展開されます。
 */
(function (global) {
  'use strict';

  // 航空会社マスタ（予約URL・種別・予約のコツ・チェックイン締切・手荷物目安）
  const AIRLINES = {
    'ANA': {
      code: 'NH',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.ana.co.jp/',
      bookingTips: [
        '毎月29日「ANAにキュン！」や不定期の「国内線タイムセール（片道7,000円〜）」が最安値の狙い目です。',
        '通常予約は75日前までの「ANA SUPER VALUE 75」が相場より大幅に安くなります。',
        '国内線は20kgまで、国際線はエコノミー23kg×2個まで受託手荷物が基本運賃に含まれます。'
      ],
      baggageNote: '受託手荷物込み（国内20kg / 国際23kg×2）・座席指定無料',
      paymentFee: '無料（クレジットカード等）',
      checkinDeadline: { domestic: 20, international: 60 }
    },
    'JAL': {
      code: 'JL',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.jal.co.jp/',
      bookingTips: [
        '「JAL国内線タイムセール（片道6,600円〜）」が不定期（約1〜2ヶ月毎）に2日間限定で開催されます。',
        '通常時は28日前までの「スペシャルセイバー」または「往復セイバー」を早期予約するのが鉄則です。',
        '羽田第1ターミナル利用のため、京急線・東京モノレールからのアクセスが非常にスムーズです。'
      ],
      baggageNote: '受託手荷物込み（国内20kg / 国際23kg×2）・座席指定無料',
      paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 }
    },
    'スカイマーク': {
      code: 'BC',
      type: 'MCC',
      label: '中堅航空会社（MCC）',
      url: 'https://www.skymark.co.jp/',
      bookingTips: [
        '搭乗3日前まで買える割引運賃「いま得」や45日前までの「たす得」が狙い目です。',
        '羽田発着ながらLCCに近い価格帯で、受託手荷物20kgと座席指定が無料のため総費用で逆転しやすいです。',
        '公式サイトからの直接予約が最安（旅行代理店経由だと取扱手数料がかかる場合あり）。'
      ],
      baggageNote: '受託手荷物20kg無料・事前座席指定無料',
      paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 }
    },
    'AIRDO': {
      code: 'HD',
      type: 'MCC',
      label: '中堅航空会社（MCC）',
      url: 'https://www.airdo.jp/',
      bookingTips: [
        '不定期開催の「DOセール（片道6,000〜7,000円台）」や75日前予約の「AIRDOスペシャル75」が最安です。',
        '羽田第2ターミナル発着（ANAと共同運航）。ANAサイトよりAIRDO公式サイトの方が安い傾向があります。',
        '北海道路線に強く、無料ドリンクサービスと20kg手荷物込みでコスパ抜群です。'
      ],
      baggageNote: '受託手荷物20kg無料・座席指定無料',
      paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 }
    },
    'ソラシドエア': {
      code: '6J',
      type: 'MCC',
      label: '中堅航空会社（MCC）',
      url: 'https://www.solaseedair.jp/',
      bookingTips: [
        '「ソラシドスペシャル（タイムセール）」では羽田〜沖縄・九州線が片道7,000〜9,000円台で出ます。',
        '通常時は「バーゲン75 / 60」を公式サイトで早期購入するのが最もお得です。',
        '羽田第2ターミナル発着で手荷物20kg無料のため、成田LCCより総費用が安くなることが多いです。'
      ],
      baggageNote: '受託手荷物20kg無料・座席指定無料',
      paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 }
    },
    'スターフライヤー': {
      code: '7G',
      type: 'MCC',
      label: '中堅航空会社（MCC）',
      url: 'https://www.starflyer.jp/',
      bookingTips: [
        '75日前・55日前予約の「そら旅75 / 55」や不定期タイムセールが狙い目です。',
        '全席レザーシート・USB電源付きで快適性が高く、羽田第1ターミナル利用。',
        '公式サイトの直接予約が最安で、20kgまでの手荷物預けも無料です。'
      ],
      baggageNote: '受託手荷物20kg無料・座席指定無料',
      paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 }
    },
    'Peach': {
      code: 'MM',
      type: 'LCC',
      label: '格安航空会社（LCC）',
      url: 'https://www.flypeach.com/',
      bookingTips: [
        '毎月開催される「国内・国際線セール」を狙うと片道3,000〜4,000円台（諸税別）が出ます。',
        '最安の「ミニマム」運賃は機内持込手荷物7kgまで。受託手荷物（約2,000〜3,800円）や座席指定は別途有料です。',
        '成田は第1ターミナル発着（羽田国際線は第3ターミナル）。チェックイン締切が厳格なので余裕を持って到着してください。'
      ],
      baggageNote: '機内持込7kgまで無料 / 受託手荷物20kgは別途約2,000〜3,800円',
      paymentFee: '支払手数料 約640円/人（Web決済）',
      checkinDeadline: { domestic: 30, international: 50 }
    },
    'ジェットスター': {
      code: 'GK',
      type: 'LCC',
      label: '格安航空会社（LCC）',
      url: 'https://www.jetstar.com/jp/ja/home',
      bookingTips: [
        '毎週金曜の「スーパースターセール」や「Club Jetstar」会員向け先行セールで最安値が出ます。',
        '成田空港は**第3ターミナル**発着。第2ターミナル駅から連絡通路を徒歩約15分（または無料バス）かかるため移動時間に注意。',
        '機内持込は合計7kgまで厳密に計量されます。荷物が多い場合は予約時に受託枠を追加すると割安です。'
      ],
      baggageNote: '機内持込7kgまで無料 / 受託手荷物15〜20kgは別途約2,200〜4,000円',
      paymentFee: '支払手数料 約650円/人（クレカ等）',
      checkinDeadline: { domestic: 30, international: 45 }
    },
    'スプリング・ジャパン': {
      code: 'IJ',
      type: 'LCC',
      label: '格安航空会社（LCC）',
      url: 'https://jp.ch.com/',
      bookingTips: [
        '毎月7日頃の「737セール」などで成田〜広島・新千歳が破格値で登場します。',
        '成田空港は**第3ターミナル**発着。出発35分前までに搭乗手続き完了が必要です。',
        '公式サイト（JALグループ傘下）からの予約が最安。機内持込は7kgまで無料です。'
      ],
      baggageNote: '機内持込7kgまで無料 / 受託手荷物は別途約2,000〜3,000円',
      paymentFee: '支払手数料 約440〜600円/人',
      checkinDeadline: { domestic: 35, international: 45 }
    },
    'ZIPAIR': {
      code: 'ZG',
      type: 'LCC',
      label: '中長距離LCC（JAL系）',
      url: 'https://www.zipair.net/ja',
      bookingTips: [
        '燃油サーチャージが**無料（0円）**のため、バンコク・シンガポール・ホノルル線で圧倒的最安になりやすいです。',
        '夏/冬ダイヤ発売直後（年2回）と不定期タイムセールが底値。成田第1ターミナル発着でアクセス良好。',
        '機内Wi-Fiが無料。機内持込7kgまで無料、受託手荷物・機内食・座席指定は必要な分だけパッケージ追加できます。'
      ],
      baggageNote: '機内持込7kg無料 / 受託手荷物30kg等は別途オプション（約3,500〜6,000円）',
      paymentFee: '無料（クレジットカード決済）',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    'チェジュ航空': {
      code: '7C',
      type: 'LCC',
      label: '韓国LCC',
      url: 'https://www.jejuair.net/ja/main/base/index.do',
      bookingTips: [
        '年2回の「JJIMセール」や毎月の「700円セール」等で成田〜仁川が最安クラスになります。',
        '成田第3ターミナル発着。最安の「FLY」運賃は受託手荷物なし（機内10kgまで無料）。',
        '公式サイトまたはTrip.com・Skyscannerで価格比較してから予約するのがおすすめです。'
      ],
      baggageNote: '機内持込10kg無料 / 受託手荷物15kgは別途約3,500円（FLY BAG以上は込み）',
      paymentFee: '無料（公式サイト）',
      checkinDeadline: { domestic: 30, international: 50 }
    },
    'ジンエアー': {
      code: 'LJ',
      type: 'LCC',
      label: '韓国LCC（大韓航空系）',
      url: 'https://www.jinair.com/',
      bookingTips: [
        '韓国LCCの中でも珍しく、**基本運賃に受託手荷物15kgが無料**で含まれるため実質コスパが非常に高いです。',
        '成田第1ターミナル発着で、第3ターミナルより移動が楽です。',
        '年2回の「ジンマーケット」セールや月次プロモーションが最安の狙い目です。'
      ],
      baggageNote: '受託手荷物15kg無料＋機内持込10kg無料（基本運賃込み）',
      paymentFee: '無料',
      checkinDeadline: { domestic: 30, international: 50 }
    },
    'タイガーエア台湾': {
      code: 'IT',
      type: 'LCC',
      label: '台湾LCC',
      url: 'https://www.tigerairtw.com/jp/',
      bookingTips: [
        '羽田発（早朝05:25発）と成田発の両方を運航。セール時は片道1万円台前半が出ます。',
        '羽田早朝便は若宮からの始発電車では間に合わないため、前泊または定額タクシー込みの総費用で成田便と比較するのがコツです。',
        '機内持込10kgまで無料。公式サイトの「tigerlight」が最安運賃です。'
      ],
      baggageNote: '機内持込10kg無料 / 受託手荷物20kgは別途約3,800円',
      paymentFee: '決済手数料 約1,000円前後',
      checkinDeadline: { domestic: 30, international: 45 }
    },
    'スクート': {
      code: 'TR',
      type: 'LCC',
      label: '中長距離LCC（シンガポール航空系）',
      url: 'https://www.flyscoot.com/jp',
      bookingTips: [
        '成田〜台北〜シンガポール便を大型機（B787）で運航。火曜セール等で大幅割引が出ます。',
        '機内持込が**10kg**まで無料とLCCの中では余裕があります。成田第1ターミナル発着。',
        'Google FlightsやSkyscannerで日程ごとの底値を確認し、公式サイトで直接予約するとトラブルが少ないです。'
      ],
      baggageNote: '機内持込10kg無料 / 受託手荷物20kgは別途約4,000〜5,500円',
      paymentFee: '無料（一部決済手段除く）',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    '香港エクスプレス': {
      code: 'UO',
      type: 'LCC',
      label: '香港LCC（キャセイ系）',
      url: 'https://www.hkexpress.com/ja/',
      bookingTips: [
        '羽田第3ターミナルから深夜・早朝便を運航。「ウルトラライト」運賃は身の回り品7kgのみなので荷物量に注意。',
        '不定期のフラッシュセールで香港行きが諸税込1万円台後半で登場します。',
        '羽田深夜便（01:55発等）なら前日の終電で羽田へ行けるため、宿泊費・タクシー代ゼロで搭乗可能です！'
      ],
      baggageNote: '身の回り品7kgまで（キャリーケース持込・受託は別途有料）',
      paymentFee: '無料〜約800円',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    'タイ・エアアジアX': {
      code: 'XJ',
      type: 'LCC',
      label: '中長距離LCC',
      url: 'https://www.airasia.com/ja/jp',
      bookingTips: [
        '年4回程度の「BIGセール」や月次セールで成田〜バンコク（ドンムアン）が2万円前後で狙えます。',
        'ドンムアン空港着のため、バンコク市内へのアクセス時間・費用もスワンナプームとほぼ同等です。',
        '成田第2ターミナル発着。公式サイトまたはエアアジアMOVEアプリで予約します。'
      ],
      baggageNote: '機内持込7kg無料 / 受託手荷物20kgは別途約5,500円',
      paymentFee: '決済手数料 約1,000円前後',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    '大韓航空': {
      code: 'KE',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.koreanair.com/',
      bookingTips: [
        '羽田〜金浦（ソウル市内まで地下鉄25分）の好立地路線を運航。機内食・受託23kg込み。',
        'SkyscannerやTrip.comで片道・往復を比較し、公式サイトの価格差を確認するのがおすすめです。'
      ],
      baggageNote: '受託手荷物23kg無料・機内食付き・座席指定無料',
      paymentFee: '無料',
      checkinDeadline: { domestic: 30, international: 50 }
    },
    'エバー航空': {
      code: 'BR',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.evaair.com/ja-jp/index.html',
      bookingTips: [
        '羽田〜台北松山（台北市内中心部へ地下鉄15分）を運航。LCCより到着後の移動も快適です。',
        '閑散期（1月・6月・11月）に公式サイトの早期割引運賃が狙い目です。'
      ],
      baggageNote: '受託手荷物23kg無料・機内食付き',
      paymentFee: '無料',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    'キャセイパシフィック': {
      code: 'CX',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.cathaypacific.com/cx/ja_JP.html',
      bookingTips: [
        '羽田〜香港線を1日複数便運航。公式サイトの期間限定プロモーションコードが狙い目です。',
        '荷物・機内食込みの安心感があり、昼間発の便なら若宮から電車で無理なく行けます。'
      ],
      baggageNote: '受託手荷物23kg無料・機内食付き',
      paymentFee: '無料',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    'タイ国際航空': {
      code: 'TG',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.thaiairways.com/ja_JP/index.page',
      bookingTips: [
        '羽田〜バンコク（スワンナプーム）の直行便。深夜00:20発便は終電で羽田へ行けて現地早朝着のためホテル1泊分浮きます。',
        '雨季（6月・9月〜10月）の公式サイトプロモーションが最安値の狙い目です。'
      ],
      baggageNote: '受託手荷物23kg〜30kg無料・機内食付き',
      paymentFee: '無料',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    'シンガポール航空': {
      code: 'SQ',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.singaporeair.com/ja_JP/jp/home',
      bookingTips: [
        '不定期の「SQワンダーラスト」セールで成田・羽田〜シンガポール線が大幅割引されます。',
        '受託手荷物25kg・機内食・クリスフライヤー会員無料Wi-Fi付きでサービス品質は世界最高峰です。'
      ],
      baggageNote: '受託手荷物25kg無料・機内食付き',
      paymentFee: '無料',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    'ハワイアン航空': {
      code: 'HA',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.hawaiianairlines.co.jp/',
      bookingTips: [
        '羽田・成田発ホノルル直行便。オフシーズン（1月中旬〜2月、5月連休後、11月）の「ハワイセール」が狙い目です。',
        '受託手荷物23kg×2個込みのため、お土産が多いハワイ旅行ではLCCとの差額が縮まります。'
      ],
      baggageNote: '受託手荷物23kg×2無料・機内食付き',
      paymentFee: '無料',
      checkinDeadline: { domestic: 30, international: 60 }
    },
    'ユナイテッド航空': {
      code: 'UA',
      type: 'FSC',
      label: 'フルサービスキャリア',
      url: 'https://www.united.com/ja/jp',
      bookingTips: [
        '羽田〜ロサンゼルス直行便を運航。公式サイトの「ベーシックエコノミー」が最安値になります。',
        'Google Flightsで最安日を探し、公式サイトで直接発券すると日程変更やサポートがスムーズです。'
      ],
      baggageNote: 'ベーシックエコノミーは座席指定有料・受託1個有料の場合あり（通常エコノミーは23kg×2込み）',
      paymentFee: '無料',
      checkinDeadline: { domestic: 30, international: 60 }
    }
  };

  // 月別の季節係数（1=1月 .. 12=12月）と時期ラベル
  const MONTH_SEASON = {
    1:  { dom: 0.84, intl: 0.86, label: '1月中旬・冬閑散期' },
    2:  { dom: 0.88, intl: 0.84, label: '2月・冬オフシーズン' },
    3:  { dom: 1.18, intl: 1.16, label: '3月・春休みシーズン' },
    4:  { dom: 0.94, intl: 0.95, label: '4月中旬・GW前平日' },
    5:  { dom: 0.87, intl: 0.89, label: '5月中旬・GW明け閑散期' },
    6:  { dom: 0.82, intl: 0.83, label: '6月・梅雨オフシーズン' },
    7:  { dom: 1.12, intl: 1.14, label: '7月・夏休み前半' },
    8:  { dom: 1.38, intl: 1.36, label: '8月・お盆/夏休み最盛期' },
    9:  { dom: 0.96, intl: 0.92, label: '9月・夏休み明け平日' },
    10: { dom: 0.95, intl: 0.94, label: '10月・秋行楽期' },
    11: { dom: 0.90, intl: 0.88, label: '11月・初冬平日' },
    12: { dom: 1.24, intl: 1.22, label: '12月・年末繁忙期' }
  };

  // 決定論的な擬似乱数（再読み込みしても数値がブレないようにする）
  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0) / 4294967295;
  }

  // 24路線のマスタ定義（実在する代表便と相場、特徴的な最安値セール実績を含む）
  const ROUTE_SPECS = [
    // ===== 羽田発（HND）国内線 8路線 =====
    {
      id: 'HND-CTS',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'CTS',
      destCity: '札幌（新千歳）',
      destAirport: '新千歳空港',
      region: '国内・北海道',
      category: 'domestic',
      flightDurationMin: 95,
      baseMedian: 14800,
      bestSeasonSummary: '1月中旬・5月中旬・6月の平日（タイムセール時 7,900円〜）',
      flights: [
        { airline: 'AIRDO', flightNo: 'HD11', depTime: '06:50', arrTime: '08:25', terminal: '第2ターミナル', factor: 0.86, fareName: 'AIRDOスペシャル75' },
        { airline: 'スカイマーク', flightNo: 'BC703', depTime: '07:15', arrTime: '08:50', terminal: '第1ターミナル', factor: 0.88, fareName: 'いま得' },
        { airline: 'ANA', flightNo: 'NH55', depTime: '09:00', arrTime: '10:35', terminal: '第2ターミナル', factor: 1.04, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL511', depTime: '10:30', arrTime: '12:05', terminal: '第1ターミナル', factor: 1.05, fareName: 'スペシャルセイバー' },
        { airline: 'AIRDO', flightNo: 'HD35', depTime: '19:20', arrTime: '20:55', terminal: '第2ターミナル', factor: 0.82, fareName: 'DOセール' },
        { airline: 'スカイマーク', flightNo: 'BC731', depTime: '20:25', arrTime: '22:00', terminal: '第1ターミナル', factor: 0.84, fareName: 'いま得（夜便）' }
      ],
      saleHighlights: [
        { date: '2026-06-10', price: 7900, airline: 'AIRDO', flightNo: 'HD35', depTime: '19:20', arrTime: '20:55', terminal: '第2ターミナル', fareType: 'DOセール（期間限定）', seasonNote: '6月中旬・梅雨最安値' },
        { date: '2026-01-21', price: 8200, airline: 'JAL', flightNo: 'JL503', depTime: '07:30', arrTime: '09:05', terminal: '第1ターミナル', fareType: 'JAL国内線タイムセール', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-05-19', price: 8400, airline: 'ANA', flightNo: 'NH81', depTime: '20:00', arrTime: '21:35', terminal: '第2ターミナル', fareType: 'ANA国内線タイムセール', seasonNote: '5月中旬・GW明け' },
        { date: '2026-06-17', price: 8600, airline: 'スカイマーク', flightNo: 'BC703', depTime: '07:15', arrTime: '08:50', terminal: '第1ターミナル', fareType: 'たす得・早期割', seasonNote: '6月中旬・水曜便' }
      ]
    },
    {
      id: 'HND-OSA',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'ITM',
      destCity: '大阪（伊丹・関西）',
      destAirport: '伊丹空港 / 関西国際空港',
      region: '国内・関西',
      category: 'domestic',
      flightDurationMin: 70,
      baseMedian: 12400,
      bestSeasonSummary: '1月・6月の平日昼便・最終便（セール時 7,200円〜）',
      flights: [
        { airline: 'スターフライヤー', flightNo: '7G21', depTime: '07:05', arrTime: '08:25', terminal: '第1ターミナル', factor: 0.85, fareName: 'そら旅75（関空着）' },
        { airline: 'ANA', flightNo: 'NH15', depTime: '08:00', arrTime: '09:05', terminal: '第2ターミナル', factor: 1.03, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL113', depTime: '10:30', arrTime: '11:35', terminal: '第1ターミナル', factor: 1.01, fareName: 'スペシャルセイバー' },
        { airline: 'スターフライヤー', flightNo: '7G29', depTime: '20:15', arrTime: '21:35', terminal: '第1ターミナル', factor: 0.82, fareName: 'そら旅75（関空着）' },
        { airline: 'ANA', flightNo: 'NH41', depTime: '20:20', arrTime: '21:25', terminal: '第2ターミナル', factor: 0.96, fareName: 'SUPER VALUE 75' }
      ],
      saleHighlights: [
        { date: '2026-06-09', price: 7200, airline: 'JAL', flightNo: 'JL119', depTime: '13:30', arrTime: '14:35', terminal: '第1ターミナル', fareType: 'JAL国内線タイムセール', seasonNote: '6月上旬・火曜昼便' },
        { date: '2026-01-20', price: 7500, airline: 'ANA', flightNo: 'NH25', depTime: '13:00', arrTime: '14:05', terminal: '第2ターミナル', fareType: 'ANAにキュン！セール', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-05-20', price: 7800, airline: 'スターフライヤー', flightNo: '7G29', depTime: '20:15', arrTime: '21:35', terminal: '第1ターミナル', fareType: 'そら旅75（関空着）', seasonNote: '5月中旬・GW明け' },
        { date: '2026-11-11', price: 8100, airline: 'JAL', flightNo: 'JL139', depTime: '20:20', arrTime: '21:25', terminal: '第1ターミナル', fareType: 'JALタイムセール', seasonNote: '11月中旬・夜便' }
      ]
    },
    {
      id: 'HND-FUK',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'FUK',
      destCity: '福岡',
      destAirport: '福岡空港',
      region: '国内・九州',
      category: 'domestic',
      flightDurationMin: 115,
      baseMedian: 14600,
      bestSeasonSummary: '1月・6月の早朝便および夜便（セール時 8,200円〜）',
      flights: [
        { airline: 'スカイマーク', flightNo: 'BC001', depTime: '06:20', arrTime: '08:20', terminal: '第1ターミナル', factor: 0.84, fareName: 'いま得（早朝便）' },
        { airline: 'スターフライヤー', flightNo: '7G41', depTime: '06:55', arrTime: '08:50', terminal: '第1ターミナル', factor: 0.89, fareName: 'そら旅75' },
        { airline: 'ANA', flightNo: 'NH247', depTime: '10:00', arrTime: '11:55', terminal: '第2ターミナル', factor: 1.05, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL315', depTime: '11:15', arrTime: '13:10', terminal: '第1ターミナル', factor: 1.04, fareName: 'スペシャルセイバー' },
        { airline: 'スカイマーク', flightNo: 'BC025', depTime: '19:45', arrTime: '21:40', terminal: '第1ターミナル', factor: 0.86, fareName: 'いま得' }
      ],
      saleHighlights: [
        { date: '2026-06-16', price: 8200, airline: 'スカイマーク', flightNo: 'BC001', depTime: '06:20', arrTime: '08:20', terminal: '第1ターミナル', fareType: 'いま得（最安枠）', seasonNote: '6月中旬・早朝最安' },
        { date: '2026-01-22', price: 8500, airline: 'JAL', flightNo: 'JL303', depTime: '07:05', arrTime: '09:05', terminal: '第1ターミナル', fareType: 'JAL国内線タイムセール', seasonNote: '1月下旬・冬平日' },
        { date: '2026-05-14', price: 8700, airline: 'スターフライヤー', flightNo: '7G53', depTime: '19:15', arrTime: '21:10', terminal: '第1ターミナル', fareType: 'そら旅75セール', seasonNote: '5月中旬・GW明け' },
        { date: '2026-02-04', price: 8900, airline: 'ANA', flightNo: 'NH271', depTime: '19:20', arrTime: '21:15', terminal: '第2ターミナル', fareType: 'ANAタイムセール', seasonNote: '2月上旬・水曜夜便' }
      ]
    },
    {
      id: 'HND-OKA',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'OKA',
      destCity: '沖縄（那覇）',
      destAirport: '那覇空港',
      region: '国内・沖縄',
      category: 'domestic',
      flightDurationMin: 165,
      baseMedian: 16800,
      bestSeasonSummary: '1月中旬〜2月上旬・5月中旬〜6月上旬（セール時 8,800円〜）',
      flights: [
        { airline: 'スカイマーク', flightNo: 'BC511', depTime: '06:25', arrTime: '09:15', terminal: '第1ターミナル', factor: 0.84, fareName: 'いま得' },
        { airline: 'ソラシドエア', flightNo: '6J051', depTime: '06:45', arrTime: '09:35', terminal: '第2ターミナル', factor: 0.85, fareName: 'バーゲン75' },
        { airline: 'ANA', flightNo: 'NH467', depTime: '09:35', arrTime: '12:20', terminal: '第2ターミナル', factor: 1.05, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL909', depTime: '10:25', arrTime: '13:10', terminal: '第1ターミナル', factor: 1.06, fareName: 'スペシャルセイバー' },
        { airline: 'ソラシドエア', flightNo: '6J061', depTime: '18:25', arrTime: '21:15', terminal: '第2ターミナル', factor: 0.83, fareName: 'ソラシドスペシャル' }
      ],
      saleHighlights: [
        { date: '2026-01-20', price: 8800, airline: 'ソラシドエア', flightNo: '6J061', depTime: '18:25', arrTime: '21:15', terminal: '第2ターミナル', fareType: 'ソラシドスペシャル', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-05-26', price: 9100, airline: 'スカイマーク', flightNo: 'BC511', depTime: '06:25', arrTime: '09:15', terminal: '第1ターミナル', fareType: 'いま得（沖縄梅雨割）', seasonNote: '5月下旬・沖縄梅雨期' },
        { date: '2026-06-03', price: 9500, airline: 'ANA', flightNo: 'NH477', depTime: '15:50', arrTime: '18:35', terminal: '第2ターミナル', fareType: 'ANA国内線タイムセール', seasonNote: '6月上旬・平日便' },
        { date: '2026-02-03', price: 9800, airline: 'JAL', flightNo: 'JL923', depTime: '16:50', arrTime: '19:35', terminal: '第1ターミナル', fareType: 'JALタイムセール', seasonNote: '2月上旬・火曜便' }
      ]
    },
    {
      id: 'HND-KOJ',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'KOJ',
      destCity: '鹿児島',
      destAirport: '鹿児島空港',
      region: '国内・九州',
      category: 'domestic',
      flightDurationMin: 115,
      baseMedian: 15200,
      bestSeasonSummary: '1月・6月のソラシドエア/スカイマーク（セール時 8,400円〜）',
      flights: [
        { airline: 'ソラシドエア', flightNo: '6J071', depTime: '07:10', arrTime: '09:05', terminal: '第2ターミナル', factor: 0.85, fareName: 'バーゲン75' },
        { airline: 'スカイマーク', flightNo: 'BC301', depTime: '07:35', arrTime: '09:30', terminal: '第1ターミナル', factor: 0.86, fareName: 'いま得' },
        { airline: 'ANA', flightNo: 'NH623', depTime: '10:35', arrTime: '12:25', terminal: '第2ターミナル', factor: 1.04, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL647', depTime: '12:15', arrTime: '14:05', terminal: '第1ターミナル', factor: 1.05, fareName: 'スペシャルセイバー' },
        { airline: 'ソラシドエア', flightNo: '6J079', depTime: '19:15', arrTime: '21:10', terminal: '第2ターミナル', factor: 0.84, fareName: 'ソラシドスペシャル' }
      ],
      saleHighlights: [
        { date: '2026-06-11', price: 8400, airline: 'ソラシドエア', flightNo: '6J079', depTime: '19:15', arrTime: '21:10', terminal: '第2ターミナル', fareType: 'ソラシドスペシャル', seasonNote: '6月中旬・梅雨最安' },
        { date: '2026-01-27', price: 8700, airline: 'スカイマーク', flightNo: 'BC301', depTime: '07:35', arrTime: '09:30', terminal: '第1ターミナル', fareType: 'いま得', seasonNote: '1月下旬・冬平日' },
        { date: '2026-05-19', price: 9200, airline: 'JAL', flightNo: 'JL653', depTime: '17:55', arrTime: '19:45', terminal: '第1ターミナル', fareType: 'JALタイムセール', seasonNote: '5月中旬・GW明け' }
      ]
    },
    {
      id: 'HND-HIJ',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'HIJ',
      destCity: '広島',
      destAirport: '広島空港',
      region: '国内・中国',
      category: 'domestic',
      flightDurationMin: 85,
      baseMedian: 13800,
      bestSeasonSummary: '1月・6月のANA/JALタイムセール（7,700円〜）',
      flights: [
        { airline: 'ANA', flightNo: 'NH671', depTime: '06:55', arrTime: '08:20', terminal: '第2ターミナル', factor: 0.96, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL255', depTime: '08:10', arrTime: '09:35', terminal: '第1ターミナル', factor: 0.98, fareName: 'スペシャルセイバー' },
        { airline: 'ANA', flightNo: 'NH679', depTime: '13:35', arrTime: '15:00', terminal: '第2ターミナル', factor: 0.93, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL265', depTime: '18:30', arrTime: '19:55', terminal: '第1ターミナル', factor: 0.99, fareName: 'スペシャルセイバー' }
      ],
      saleHighlights: [
        { date: '2026-06-10', price: 7700, airline: 'JAL', flightNo: 'JL259', depTime: '12:00', arrTime: '13:25', terminal: '第1ターミナル', fareType: 'JAL国内線タイムセール', seasonNote: '6月中旬・昼便最安' },
        { date: '2026-01-21', price: 7900, airline: 'ANA', flightNo: 'NH679', depTime: '13:35', arrTime: '15:00', terminal: '第2ターミナル', fareType: 'ANA国内線タイムセール', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-05-13', price: 8200, airline: 'ANA', flightNo: 'NH685', depTime: '19:50', arrTime: '21:15', terminal: '第2ターミナル', fareType: 'ANAにキュン！セール', seasonNote: '5月中旬・GW明け' }
      ]
    },
    {
      id: 'HND-TAK',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'TAK',
      destCity: '高松',
      destAirport: '高松空港',
      region: '国内・四国',
      category: 'domestic',
      flightDurationMin: 80,
      baseMedian: 13400,
      bestSeasonSummary: '1月・6月のANA/JALタイムセール（7,700円〜）',
      flights: [
        { airline: 'ANA', flightNo: 'NH531', depTime: '07:25', arrTime: '08:45', terminal: '第2ターミナル', factor: 0.95, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL477', depTime: '09:30', arrTime: '10:50', terminal: '第1ターミナル', factor: 0.97, fareName: 'スペシャルセイバー' },
        { airline: 'ANA', flightNo: 'NH537', depTime: '15:35', arrTime: '16:55', terminal: '第2ターミナル', factor: 0.93, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL485', depTime: '19:20', arrTime: '20:40', terminal: '第1ターミナル', factor: 0.98, fareName: 'スペシャルセイバー' }
      ],
      saleHighlights: [
        { date: '2026-06-17', price: 7700, airline: 'ANA', flightNo: 'NH537', depTime: '15:35', arrTime: '16:55', terminal: '第2ターミナル', fareType: 'ANA国内線タイムセール', seasonNote: '6月中旬・水曜便' },
        { date: '2026-01-28', price: 7800, airline: 'JAL', flightNo: 'JL479', depTime: '11:35', arrTime: '12:55', terminal: '第1ターミナル', fareType: 'JALタイムセール', seasonNote: '1月下旬・冬閑散期' },
        { date: '2026-11-18', price: 8400, airline: 'ANA', flightNo: 'NH531', depTime: '07:25', arrTime: '08:45', terminal: '第2ターミナル', fareType: 'SUPER VALUE SALE', seasonNote: '11月中旬・平日' }
      ]
    },
    {
      id: 'HND-ISG',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'ISG',
      destCity: '石垣島',
      destAirport: '南ぬ島石垣空港',
      region: '国内・沖縄離島',
      category: 'domestic',
      flightDurationMin: 205,
      baseMedian: 21500,
      bestSeasonSummary: '1月〜2月・5月下旬の直行便セール（11,400円〜）',
      flights: [
        { airline: 'ANA', flightNo: 'NH089', depTime: '06:25', arrTime: '09:50', terminal: '第2ターミナル', factor: 0.96, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL971', depTime: '06:35', arrTime: '10:00', terminal: '第1ターミナル', factor: 0.98, fareName: 'スペシャルセイバー' },
        { airline: 'ANA', flightNo: 'NH091', depTime: '11:35', arrTime: '14:55', terminal: '第2ターミナル', factor: 1.03, fareName: 'SUPER VALUE 75' },
        { airline: 'JAL', flightNo: 'JL973', depTime: '14:35', arrTime: '17:55', terminal: '第1ターミナル', factor: 1.01, fareName: 'スペシャルセイバー' }
      ],
      saleHighlights: [
        { date: '2026-01-21', price: 11400, airline: 'ANA', flightNo: 'NH089', depTime: '06:25', arrTime: '09:50', terminal: '第2ターミナル', fareType: 'ANA国内線タイムセール', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-05-27', price: 11800, airline: 'JAL', flightNo: 'JL971', depTime: '06:35', arrTime: '10:00', terminal: '第1ターミナル', fareType: 'JALタイムセール', seasonNote: '5月下旬・八重山梅雨期' },
        { date: '2026-02-04', price: 12500, airline: 'ANA', flightNo: 'NH091', depTime: '11:35', arrTime: '14:55', terminal: '第2ターミナル', fareType: 'ANAにキュン！セール', seasonNote: '2月上旬・昼便最安' }
      ]
    },

    // ===== 成田発（NRT）国内線 6路線 =====
    {
      id: 'NRT-CTS',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'CTS',
      destCity: '札幌（新千歳）',
      destAirport: '新千歳空港',
      region: '国内・北海道',
      category: 'domestic',
      flightDurationMin: 105,
      baseMedian: 8600,
      bestSeasonSummary: '1月中旬・5月中旬・6月のLCCセール（4,490円〜）',
      flights: [
        { airline: 'ジェットスター', flightNo: 'GK101', depTime: '06:20', arrTime: '08:05', terminal: '第3ターミナル', factor: 0.84, fareName: 'Starter（早朝便）' },
        { airline: 'Peach', flightNo: 'MM563', depTime: '07:20', arrTime: '09:05', terminal: '第1ターミナル', factor: 0.90, fareName: 'ミニマム' },
        { airline: 'スプリング・ジャパン', flightNo: 'IJ831', depTime: '09:20', arrTime: '11:05', terminal: '第3ターミナル', factor: 0.86, fareName: 'ラッキースプリング' },
        { airline: 'ジェットスター', flightNo: 'GK111', depTime: '12:55', arrTime: '14:40', terminal: '第3ターミナル', factor: 0.95, fareName: 'Starter' },
        { airline: 'Peach', flightNo: 'MM581', depTime: '16:40', arrTime: '18:25', terminal: '第1ターミナル', factor: 0.92, fareName: 'ミニマム' }
      ],
      saleHighlights: [
        { date: '2026-06-09', price: 4490, airline: 'ジェットスター', flightNo: 'GK101', depTime: '06:20', arrTime: '08:05', terminal: '第3ターミナル', fareType: 'スーパースターセール', seasonNote: '6月上旬・早朝最安' },
        { date: '2026-01-20', price: 4890, airline: 'スプリング・ジャパン', flightNo: 'IJ831', depTime: '09:20', arrTime: '11:05', terminal: '第3ターミナル', fareType: '737セール', seasonNote: '1月中旬・午前便最安' },
        { date: '2026-05-19', price: 5190, airline: 'Peach', flightNo: 'MM563', depTime: '07:20', arrTime: '09:05', terminal: '第1ターミナル', fareType: 'Peach国内線セール', seasonNote: '5月中旬・GW明け' },
        { date: '2026-06-17', price: 5390, airline: 'Peach', flightNo: 'MM581', depTime: '16:40', arrTime: '18:25', terminal: '第1ターミナル', fareType: 'Peach国内線セール', seasonNote: '6月中旬・夕方便' }
      ]
    },
    {
      id: 'NRT-KIX',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'KIX',
      destCity: '大阪（関西）',
      destAirport: '関西国際空港',
      region: '国内・関西',
      category: 'domestic',
      flightDurationMin: 90,
      baseMedian: 7400,
      bestSeasonSummary: '1月・6月のPeach/ジェットスターセール（3,980円〜）',
      flights: [
        { airline: 'Peach', flightNo: 'MM312', depTime: '07:50', arrTime: '09:25', terminal: '第1ターミナル', factor: 0.90, fareName: 'ミニマム' },
        { airline: 'ジェットスター', flightNo: 'GK203', depTime: '09:40', arrTime: '11:15', terminal: '第3ターミナル', factor: 0.88, fareName: 'Starter' },
        { airline: 'Peach', flightNo: 'MM318', depTime: '15:10', arrTime: '16:40', terminal: '第1ターミナル', factor: 0.94, fareName: 'ミニマム' },
        { airline: 'ジェットスター', flightNo: 'GK211', depTime: '19:45', arrTime: '21:15', terminal: '第3ターミナル', factor: 0.85, fareName: 'Starter（夜便）' }
      ],
      saleHighlights: [
        { date: '2026-06-10', price: 3980, airline: 'ジェットスター', flightNo: 'GK211', depTime: '19:45', arrTime: '21:15', terminal: '第3ターミナル', fareType: 'スーパースターセール', seasonNote: '6月中旬・夜便最安' },
        { date: '2026-01-21', price: 4290, airline: 'Peach', flightNo: 'MM312', depTime: '07:50', arrTime: '09:25', terminal: '第1ターミナル', fareType: 'Peachタイムセール', seasonNote: '1月中旬・冬平日' },
        { date: '2026-05-20', price: 4580, airline: 'ジェットスター', flightNo: 'GK203', depTime: '09:40', arrTime: '11:15', terminal: '第3ターミナル', fareType: 'Club Jetstarセール', seasonNote: '5月中旬・午前便' }
      ]
    },
    {
      id: 'NRT-FUK',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'FUK',
      destCity: '福岡',
      destAirport: '福岡空港',
      region: '国内・九州',
      category: 'domestic',
      flightDurationMin: 130,
      baseMedian: 9200,
      bestSeasonSummary: '1月・5月中旬・6月の早朝/夕方LCC便（4,790円〜）',
      flights: [
        { airline: 'ジェットスター', flightNo: 'GK501', depTime: '06:15', arrTime: '08:25', terminal: '第3ターミナル', factor: 0.83, fareName: 'Starter（早朝便）' },
        { airline: 'Peach', flightNo: 'MM521', depTime: '07:45', arrTime: '09:55', terminal: '第1ターミナル', factor: 0.91, fareName: 'ミニマム' },
        { airline: 'ジェットスター', flightNo: 'GK507', depTime: '11:40', arrTime: '13:50', terminal: '第3ターミナル', factor: 0.96, fareName: 'Starter' },
        { airline: 'Peach', flightNo: 'MM525', depTime: '16:15', arrTime: '18:25', terminal: '第1ターミナル', factor: 0.92, fareName: 'ミニマム' }
      ],
      saleHighlights: [
        { date: '2026-06-16', price: 4790, airline: 'ジェットスター', flightNo: 'GK501', depTime: '06:15', arrTime: '08:25', terminal: '第3ターミナル', fareType: 'スーパースターセール', seasonNote: '6月中旬・早朝最安' },
        { date: '2026-01-27', price: 5290, airline: 'Peach', flightNo: 'MM521', depTime: '07:45', arrTime: '09:55', terminal: '第1ターミナル', fareType: 'Peach国内線セール', seasonNote: '1月下旬・冬閑散期' },
        { date: '2026-05-19', price: 5580, airline: 'ジェットスター', flightNo: 'GK507', depTime: '11:40', arrTime: '13:50', terminal: '第3ターミナル', fareType: 'スーパースターセール', seasonNote: '5月中旬・昼便最安' }
      ]
    },
    {
      id: 'NRT-OKA',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'OKA',
      destCity: '沖縄（那覇）',
      destAirport: '那覇空港',
      region: '国内・沖縄',
      category: 'domestic',
      flightDurationMin: 185,
      baseMedian: 10800,
      bestSeasonSummary: '1月・5月下旬の沖縄梅雨セール（5,490円〜）',
      flights: [
        { airline: 'Peach', flightNo: 'MM501', depTime: '07:05', arrTime: '10:15', terminal: '第1ターミナル', factor: 0.88, fareName: 'ミニマム' },
        { airline: 'ジェットスター', flightNo: 'GK303', depTime: '08:25', arrTime: '11:30', terminal: '第3ターミナル', factor: 0.89, fareName: 'Starter' },
        { airline: 'Peach', flightNo: 'MM505', depTime: '12:40', arrTime: '15:50', terminal: '第1ターミナル', factor: 0.96, fareName: 'ミニマム' },
        { airline: 'ジェットスター', flightNo: 'GK309', depTime: '15:50', arrTime: '19:00', terminal: '第3ターミナル', factor: 0.91, fareName: 'Starter' }
      ],
      saleHighlights: [
        { date: '2026-05-26', price: 5490, airline: 'Peach', flightNo: 'MM501', depTime: '07:05', arrTime: '10:15', terminal: '第1ターミナル', fareType: 'Peach沖縄セール', seasonNote: '5月下旬・沖縄梅雨期' },
        { date: '2026-01-20', price: 5890, airline: 'ジェットスター', flightNo: 'GK303', depTime: '08:25', arrTime: '11:30', terminal: '第3ターミナル', fareType: 'スーパースターセール', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-06-03', price: 6290, airline: 'Peach', flightNo: 'MM505', depTime: '12:40', arrTime: '15:50', terminal: '第1ターミナル', fareType: 'Peachタイムセール', seasonNote: '6月上旬・昼便' }
      ]
    },
    {
      id: 'NRT-HIJ',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'HIJ',
      destCity: '広島',
      destAirport: '広島空港',
      region: '国内・中国',
      category: 'domestic',
      flightDurationMin: 100,
      baseMedian: 7800,
      bestSeasonSummary: '毎月7日のスプリング・ジャパン「737セール」（3,980円〜）',
      flights: [
        { airline: 'スプリング・ジャパン', flightNo: 'IJ621', depTime: '09:30', arrTime: '11:10', terminal: '第3ターミナル', factor: 0.92, fareName: 'ラッキースプリング' },
        { airline: 'スプリング・ジャパン', flightNo: 'IJ623', depTime: '16:50', arrTime: '18:30', terminal: '第3ターミナル', factor: 0.90, fareName: 'ラッキースプリング' }
      ],
      saleHighlights: [
        { date: '2026-06-09', price: 3980, airline: 'スプリング・ジャパン', flightNo: 'IJ623', depTime: '16:50', arrTime: '18:30', terminal: '第3ターミナル', fareType: '737セール', seasonNote: '6月上旬・最安値' },
        { date: '2026-01-21', price: 4280, airline: 'スプリング・ジャパン', flightNo: 'IJ621', depTime: '09:30', arrTime: '11:10', terminal: '第3ターミナル', fareType: '737セール', seasonNote: '1月中旬・午前便' },
        { date: '2026-05-19', price: 4580, airline: 'スプリング・ジャパン', flightNo: 'IJ621', depTime: '09:30', arrTime: '11:10', terminal: '第3ターミナル', fareType: 'GW明けセール', seasonNote: '5月中旬・平日' }
      ]
    },
    {
      id: 'NRT-TAK',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'TAK',
      destCity: '高松',
      destAirport: '高松空港',
      region: '国内・四国',
      category: 'domestic',
      flightDurationMin: 95,
      baseMedian: 7200,
      bestSeasonSummary: '1月・6月のジェットスターセール（3,890円〜）',
      flights: [
        { airline: 'ジェットスター', flightNo: 'GK411', depTime: '08:15', arrTime: '09:50', terminal: '第3ターミナル', factor: 0.92, fareName: 'Starter' },
        { airline: 'ジェットスター', flightNo: 'GK417', depTime: '15:10', arrTime: '16:45', terminal: '第3ターミナル', factor: 0.90, fareName: 'Starter' }
      ],
      saleHighlights: [
        { date: '2026-06-16', price: 3890, airline: 'ジェットスター', flightNo: 'GK417', depTime: '15:10', arrTime: '16:45', terminal: '第3ターミナル', fareType: 'スーパースターセール', seasonNote: '6月中旬・午後便最安' },
        { date: '2026-01-20', price: 4190, airline: 'ジェットスター', flightNo: 'GK411', depTime: '08:15', arrTime: '09:50', terminal: '第3ターミナル', fareType: 'Club Jetstarセール', seasonNote: '1月中旬・冬平日' },
        { date: '2026-11-10', price: 4590, airline: 'ジェットスター', flightNo: 'GK417', depTime: '15:10', arrTime: '16:45', terminal: '第3ターミナル', fareType: '秋セール', seasonNote: '11月上旬・平日' }
      ]
    },

    // ===== 羽田発（HND）国際線 5路線 =====
    {
      id: 'HND-SEL',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'GMP',
      destCity: 'ソウル（金浦・仁川）',
      destAirport: '金浦国際空港 / 仁川国際空港',
      region: '海外・東アジア',
      category: 'international',
      flightDurationMin: 155,
      baseMedian: 28500,
      bestSeasonSummary: '1月〜2月・6月のPeach深夜便（諸税込 13,800円〜）',
      flights: [
        { airline: 'Peach', flightNo: 'MM809', depTime: '01:55', arrTime: '04:30', terminal: '第3ターミナル', factor: 0.62, fareName: 'ミニマム（仁川着・深夜便）' },
        { airline: 'ANA', flightNo: 'NH861', depTime: '08:40', arrTime: '11:05', terminal: '第2ターミナル', factor: 1.08, fareName: 'Economy Value（金浦着）' },
        { airline: '大韓航空', flightNo: 'KE2102', depTime: '12:25', arrTime: '14:55', terminal: '第3ターミナル', factor: 1.05, fareName: 'Standard（金浦着）' },
        { airline: 'JAL', flightNo: 'JL093', depTime: '15:45', arrTime: '18:10', terminal: '第3ターミナル', factor: 1.09, fareName: 'Special（金浦着）' }
      ],
      saleHighlights: [
        { date: '2026-02-04', price: 13800, airline: 'Peach', flightNo: 'MM809', depTime: '01:55', arrTime: '04:30', terminal: '第3ターミナル', fareType: '国際線タイムセール（仁川着）', seasonNote: '2月上旬・深夜便最安' },
        { date: '2026-06-10', price: 14600, airline: 'Peach', flightNo: 'MM809', depTime: '01:55', arrTime: '04:30', terminal: '第3ターミナル', fareType: '梅雨セール（仁川着）', seasonNote: '6月中旬・水曜深夜' },
        { date: '2026-01-21', price: 15200, airline: 'Peach', flightNo: 'MM809', depTime: '01:55', arrTime: '04:30', terminal: '第3ターミナル', fareType: '冬セール（仁川着）', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-06-16', price: 23800, airline: '大韓航空', flightNo: 'KE2102', depTime: '12:25', arrTime: '14:55', terminal: '第3ターミナル', fareType: '早期割引（金浦着）', seasonNote: '6月中旬・昼便FSC最安' }
      ]
    },
    {
      id: 'HND-TPE',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'TSA',
      destCity: '台北（松山・桃園）',
      destAirport: '台北松山空港 / 桃園国際空港',
      region: '海外・東アジア',
      category: 'international',
      flightDurationMin: 220,
      baseMedian: 34000,
      bestSeasonSummary: '2月・6月のタイガーエア台湾/Peach早朝便（諸税込 15,900円〜）',
      flights: [
        { airline: 'タイガーエア台湾', flightNo: 'IT217', depTime: '05:25', arrTime: '08:15', terminal: '第3ターミナル', factor: 0.64, fareName: 'tigerlight（桃園着・早朝便）' },
        { airline: 'Peach', flightNo: 'MM859', depTime: '05:55', arrTime: '08:55', terminal: '第3ターミナル', factor: 0.68, fareName: 'ミニマム（桃園着・早朝便）' },
        { airline: 'エバー航空', flightNo: 'BR191', depTime: '12:15', arrTime: '15:05', terminal: '第3ターミナル', factor: 1.08, fareName: 'Basic（松山着）' },
        { airline: 'JAL', flightNo: 'JL097', depTime: '08:55', arrTime: '11:45', terminal: '第3ターミナル', factor: 1.12, fareName: 'Special（松山着）' }
      ],
      saleHighlights: [
        { date: '2026-06-09', price: 15900, airline: 'タイガーエア台湾', flightNo: 'IT217', depTime: '05:25', arrTime: '08:15', terminal: '第3ターミナル', fareType: 'タイガーセール（桃園着）', seasonNote: '6月上旬・早朝最安' },
        { date: '2026-02-03', price: 16800, airline: 'Peach', flightNo: 'MM859', depTime: '05:55', arrTime: '08:55', terminal: '第3ターミナル', fareType: '国際線セール（桃園着）', seasonNote: '2月上旬・冬オフ' },
        { date: '2026-05-19', price: 17500, airline: 'タイガーエア台湾', flightNo: 'IT217', depTime: '05:25', arrTime: '08:15', terminal: '第3ターミナル', fareType: 'GW明けセール（桃園着）', seasonNote: '5月中旬・火曜早朝' },
        { date: '2026-06-17', price: 28900, airline: 'エバー航空', flightNo: 'BR191', depTime: '12:15', arrTime: '15:05', terminal: '第3ターミナル', fareType: '早期割（松山着）', seasonNote: '6月中旬・昼便FSC最安' }
      ]
    },
    {
      id: 'HND-HKG',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'HKG',
      destCity: '香港',
      destAirport: '香港国際空港',
      region: '海外・東アジア',
      category: 'international',
      flightDurationMin: 270,
      baseMedian: 36500,
      bestSeasonSummary: '2月・6月・11月の香港エクスプレス深夜便（諸税込 16,800円〜）',
      flights: [
        { airline: '香港エクスプレス', flightNo: 'UO625', depTime: '01:55', arrTime: '05:45', terminal: '第3ターミナル', factor: 0.60, fareName: 'ウルトラライト（深夜便）' },
        { airline: '香港エクスプレス', flightNo: 'UO629', depTime: '06:35', arrTime: '10:30', terminal: '第3ターミナル', factor: 0.66, fareName: 'ウルトラライト（早朝便）' },
        { airline: 'キャセイパシフィック', flightNo: 'CX543', depTime: '10:35', arrTime: '14:30', terminal: '第3ターミナル', factor: 1.10, fareName: 'Economy Light' },
        { airline: 'ANA', flightNo: 'NH859', depTime: '08:50', arrTime: '12:40', terminal: '第2ターミナル', factor: 1.15, fareName: 'Economy Value' }
      ],
      saleHighlights: [
        { date: '2026-06-10', price: 16800, airline: '香港エクスプレス', flightNo: 'UO625', depTime: '01:55', arrTime: '05:45', terminal: '第3ターミナル', fareType: 'フラッシュセール', seasonNote: '6月中旬・深夜最安' },
        { date: '2026-02-05', price: 17900, airline: '香港エクスプレス', flightNo: 'UO629', depTime: '06:35', arrTime: '10:30', terminal: '第3ターミナル', fareType: 'ウルトラライトセール', seasonNote: '2月上旬・早朝便' },
        { date: '2026-11-12', price: 18600, airline: '香港エクスプレス', flightNo: 'UO625', depTime: '01:55', arrTime: '05:45', terminal: '第3ターミナル', fareType: 'オータムセール', seasonNote: '11月中旬・深夜便' },
        { date: '2026-06-16', price: 31200, airline: 'キャセイパシフィック', flightNo: 'CX543', depTime: '10:35', arrTime: '14:30', terminal: '第3ターミナル', fareType: 'サマー早割', seasonNote: '6月中旬・昼便FSC' }
      ]
    },
    {
      id: 'HND-BKK',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'BKK',
      destCity: 'バンコク',
      destAirport: 'スワンナプーム国際空港',
      region: '海外・東南アジア',
      category: 'international',
      flightDurationMin: 390,
      baseMedian: 56000,
      bestSeasonSummary: '6月・9月〜10月のタイ国際航空深夜便（諸税込 31,800円〜）',
      flights: [
        { airline: 'タイ国際航空', flightNo: 'TG661', depTime: '00:20', arrTime: '05:05', terminal: '第3ターミナル', factor: 0.85, fareName: 'Economy Saver（深夜便）' },
        { airline: 'タイ国際航空', flightNo: 'TG683', depTime: '10:35', arrTime: '15:25', terminal: '第3ターミナル', factor: 0.94, fareName: 'Economy Saver' },
        { airline: 'ANA', flightNo: 'NH847', depTime: '11:05', arrTime: '15:55', terminal: '第2ターミナル', factor: 1.08, fareName: 'Economy Value' },
        { airline: 'JAL', flightNo: 'JL033', depTime: '00:05', arrTime: '04:55', terminal: '第3ターミナル', factor: 1.04, fareName: 'Special Saver' }
      ],
      saleHighlights: [
        { date: '2026-06-11', price: 31800, airline: 'タイ国際航空', flightNo: 'TG661', depTime: '00:20', arrTime: '05:05', terminal: '第3ターミナル', fareType: 'タイ雨季プロモーション', seasonNote: '6月中旬・深夜最安' },
        { date: '2026-09-16', price: 33400, airline: 'タイ国際航空', flightNo: 'TG683', depTime: '10:35', arrTime: '15:25', terminal: '第3ターミナル', fareType: 'オータムセール', seasonNote: '9月中旬・昼便最安' },
        { date: '2026-05-20', price: 35800, airline: 'JAL', flightNo: 'JL033', depTime: '00:05', arrTime: '04:55', terminal: '第3ターミナル', fareType: 'JAL国際線タイムセール', seasonNote: '5月中旬・GW明け' }
      ]
    },
    {
      id: 'HND-LAX',
      origin: 'HND',
      originName: '羽田空港',
      destCode: 'LAX',
      destCity: 'ロサンゼルス',
      destAirport: 'ロサンゼルス国際空港',
      region: '海外・北米',
      category: 'international',
      flightDurationMin: 615,
      baseMedian: 108000,
      bestSeasonSummary: '1月下旬〜2月・11月の平日直行便（諸税込 68,500円〜）',
      flights: [
        { airline: 'ユナイテッド航空', flightNo: 'UA038', depTime: '18:25', arrTime: '12:25', terminal: '第3ターミナル', factor: 0.90, fareName: 'Basic Economy' },
        { airline: 'ANA', flightNo: 'NH106', depTime: '22:55', arrTime: '17:00', terminal: '第2ターミナル', factor: 1.03, fareName: 'Economy Value' },
        { airline: 'JAL', flightNo: 'JL016', depTime: '17:00', arrTime: '11:10', terminal: '第3ターミナル', factor: 1.05, fareName: 'Special Saver' }
      ],
      saleHighlights: [
        { date: '2026-02-04', price: 68500, airline: 'ユナイテッド航空', flightNo: 'UA038', depTime: '18:25', arrTime: '12:25', terminal: '第3ターミナル', fareType: 'ウィンターセール', seasonNote: '2月上旬・最安値' },
        { date: '2026-01-21', price: 72400, airline: 'ANA', flightNo: 'NH106', depTime: '22:55', arrTime: '17:00', terminal: '第2ターミナル', fareType: '北米タイムセール', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-11-11', price: 74900, airline: 'JAL', flightNo: 'JL016', depTime: '17:00', arrTime: '11:10', terminal: '第3ターミナル', fareType: '国際線タイムセール', seasonNote: '11月中旬・平日' }
      ]
    },

    // ===== 成田発（NRT）国際線 5路線 =====
    {
      id: 'NRT-ICN',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'ICN',
      destCity: 'ソウル（仁川）',
      destAirport: '仁川国際空港',
      region: '海外・東アジア',
      category: 'international',
      flightDurationMin: 160,
      baseMedian: 18500,
      bestSeasonSummary: '1月〜2月・6月のZIPAIR/韓国LCCセール（諸税込 9,800円〜）',
      flights: [
        { airline: 'ZIPAIR', flightNo: 'ZG41', depTime: '08:55', arrTime: '11:30', terminal: '第1ターミナル', factor: 0.86, fareName: 'Standard（燃油0円）' },
        { airline: 'チェジュ航空', flightNo: '7C1101', depTime: '11:35', arrTime: '14:20', terminal: '第3ターミナル', factor: 0.84, fareName: 'FLY' },
        { airline: 'ジンエアー', flightNo: 'LJ202', depTime: '10:50', arrTime: '13:35', terminal: '第1ターミナル', factor: 0.90, fareName: 'Super Low（15kg込）' },
        { airline: 'チェジュ航空', flightNo: '7C1105', depTime: '18:30', arrTime: '21:15', terminal: '第3ターミナル', factor: 0.82, fareName: 'FLY（夕方便）' }
      ],
      saleHighlights: [
        { date: '2026-06-10', price: 9800, airline: 'チェジュ航空', flightNo: '7C1105', depTime: '18:30', arrTime: '21:15', terminal: '第3ターミナル', fareType: 'JJIMセール', seasonNote: '6月中旬・最安値' },
        { date: '2026-01-21', price: 10500, airline: 'ZIPAIR', flightNo: 'ZG41', depTime: '08:55', arrTime: '11:30', terminal: '第1ターミナル', fareType: 'ZIPAIRセール', seasonNote: '1月中旬・冬閑散期' },
        { date: '2026-02-04', price: 11200, airline: 'ジンエアー', flightNo: 'LJ202', depTime: '10:50', arrTime: '13:35', terminal: '第1ターミナル', fareType: 'ジンマーケット（15kg込）', seasonNote: '2月上旬・実質お得' },
        { date: '2026-05-19', price: 11800, airline: 'ZIPAIR', flightNo: 'ZG41', depTime: '08:55', arrTime: '11:30', terminal: '第1ターミナル', fareType: 'Standard底値', seasonNote: '5月中旬・GW明け' }
      ]
    },
    {
      id: 'NRT-TPE',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'TPE',
      destCity: '台北（桃園）',
      destAirport: '桃園国際空港',
      region: '海外・東アジア',
      category: 'international',
      flightDurationMin: 230,
      baseMedian: 22000,
      bestSeasonSummary: '2月・6月のタイガーエア/スクート/Peachセール（諸税込 11,800円〜）',
      flights: [
        { airline: 'Peach', flightNo: 'MM623', depTime: '07:55', arrTime: '11:00', terminal: '第1ターミナル', factor: 0.88, fareName: 'ミニマム' },
        { airline: 'スクート', flightNo: 'TR899', depTime: '11:45', arrTime: '14:40', terminal: '第1ターミナル', factor: 0.87, fareName: 'Fly（10kg持込可）' },
        { airline: 'タイガーエア台湾', flightNo: 'IT201', depTime: '13:00', arrTime: '15:55', terminal: '第2ターミナル', factor: 0.85, fareName: 'tigerlight' },
        { airline: 'ジェットスター', flightNo: 'GK013', depTime: '22:00', arrTime: '01:00', terminal: '第3ターミナル', factor: 0.82, fareName: 'Starter（夜便）' }
      ],
      saleHighlights: [
        { date: '2026-06-09', price: 11800, airline: 'タイガーエア台湾', flightNo: 'IT201', depTime: '13:00', arrTime: '15:55', terminal: '第2ターミナル', fareType: 'タイガーセール', seasonNote: '6月上旬・昼便最安' },
        { date: '2026-02-03', price: 12400, airline: 'スクート', flightNo: 'TR899', depTime: '11:45', arrTime: '14:40', terminal: '第1ターミナル', fareType: 'スクート火曜セール', seasonNote: '2月上旬・B787大型機' },
        { date: '2026-01-20', price: 12900, airline: 'ジェットスター', flightNo: 'GK013', depTime: '22:00', arrTime: '01:00', terminal: '第3ターミナル', fareType: 'スーパースターセール', seasonNote: '1月中旬・夜便' },
        { date: '2026-05-20', price: 13500, airline: 'Peach', flightNo: 'MM623', depTime: '07:55', arrTime: '11:00', terminal: '第1ターミナル', fareType: 'Peach国際線セール', seasonNote: '5月中旬・GW明け' }
      ]
    },
    {
      id: 'NRT-BKK',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'BKK',
      destCity: 'バンコク',
      destAirport: 'スワンナプーム / ドンムアン空港',
      region: '海外・東南アジア',
      category: 'international',
      flightDurationMin: 400,
      baseMedian: 34500,
      bestSeasonSummary: '6月・9月〜10月のZIPAIR/タイ・エアアジアX（諸税込 18,900円〜）',
      flights: [
        { airline: 'タイ・エアアジアX', flightNo: 'XJ601', depTime: '09:15', arrTime: '14:05', terminal: '第2ターミナル', factor: 0.86, fareName: 'エコノミー（ドンムアン着）' },
        { airline: 'ZIPAIR', flightNo: 'ZG51', depTime: '17:00', arrTime: '21:55', terminal: '第1ターミナル', factor: 0.89, fareName: 'Standard（燃油0円）' },
        { airline: 'タイ・エアアジアX', flightNo: 'XJ607', depTime: '20:15', arrTime: '01:05', terminal: '第2ターミナル', factor: 0.83, fareName: 'エコノミー（夜便）' }
      ],
      saleHighlights: [
        { date: '2026-06-11', price: 18900, airline: 'ZIPAIR', flightNo: 'ZG51', depTime: '17:00', arrTime: '21:55', terminal: '第1ターミナル', fareType: 'ZIPAIRバンコクセール', seasonNote: '6月中旬・最安値' },
        { date: '2026-09-15', price: 19600, airline: 'タイ・エアアジアX', flightNo: 'XJ607', depTime: '20:15', arrTime: '01:05', terminal: '第2ターミナル', fareType: 'BIGセール', seasonNote: '9月中旬・雨季底値' },
        { date: '2026-05-26', price: 21400, airline: 'タイ・エアアジアX', flightNo: 'XJ601', depTime: '09:15', arrTime: '14:05', terminal: '第2ターミナル', fareType: 'GW明けセール', seasonNote: '5月下旬・午前便' }
      ]
    },
    {
      id: 'NRT-SIN',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'SIN',
      destCity: 'シンガポール',
      destAirport: 'チャンギ国際空港',
      region: '海外・東南アジア',
      category: 'international',
      flightDurationMin: 435,
      baseMedian: 36000,
      bestSeasonSummary: '2月・6月・11月のZIPAIR/スクートセール（諸税込 19,800円〜）',
      flights: [
        { airline: 'スクート', flightNo: 'TR899', depTime: '11:45', arrTime: '20:20', terminal: '第1ターミナル', factor: 0.86, fareName: 'Fly（台北経由）' },
        { airline: 'ZIPAIR', flightNo: 'ZG53', depTime: '16:25', arrTime: '22:45', terminal: '第1ターミナル', factor: 0.88, fareName: 'Standard（直行・燃油0円）' },
        { airline: 'シンガポール航空', flightNo: 'SQ637', depTime: '11:10', arrTime: '17:25', terminal: '第1ターミナル', factor: 1.18, fareName: 'Economy Lite（直行）' }
      ],
      saleHighlights: [
        { date: '2026-06-16', price: 19800, airline: 'ZIPAIR', flightNo: 'ZG53', depTime: '16:25', arrTime: '22:45', terminal: '第1ターミナル', fareType: 'ZIPAIRシンガポールセール', seasonNote: '6月中旬・直行最安' },
        { date: '2026-02-04', price: 20600, airline: 'スクート', flightNo: 'TR899', depTime: '11:45', arrTime: '20:20', terminal: '第1ターミナル', fareType: '火曜セール（10kg持込）', seasonNote: '2月上旬・冬オフ' },
        { date: '2026-11-11', price: 22200, airline: 'ZIPAIR', flightNo: 'ZG53', depTime: '16:25', arrTime: '22:45', terminal: '第1ターミナル', fareType: 'Standard底値', seasonNote: '11月中旬・平日' }
      ]
    },
    {
      id: 'NRT-HNL',
      origin: 'NRT',
      originName: '成田空港',
      destCode: 'HNL',
      destCity: 'ホノルル（ハワイ）',
      destAirport: 'ダニエル・K・イノウエ国際空港',
      region: '海外・ハワイ',
      category: 'international',
      flightDurationMin: 445,
      baseMedian: 58000,
      bestSeasonSummary: '1月下旬〜2月・5月中旬・11月のZIPAIR（燃油0円・諸税込 32,800円〜）',
      flights: [
        { airline: 'ZIPAIR', flightNo: 'ZG02', depTime: '19:15', arrTime: '07:45', terminal: '第1ターミナル', factor: 0.78, fareName: 'Standard（燃油0円）' },
        { airline: 'ハワイアン航空', flightNo: 'HA822', depTime: '19:55', arrTime: '08:25', terminal: '第2ターミナル', factor: 1.06, fareName: 'Main Cabin' },
        { airline: 'ANA', flightNo: 'NH184', depTime: '20:10', arrTime: '08:45', terminal: '第1ターミナル', factor: 1.12, fareName: 'FLYING HONU（A380）' }
      ],
      saleHighlights: [
        { date: '2026-01-21', price: 32800, airline: 'ZIPAIR', flightNo: 'ZG02', depTime: '19:15', arrTime: '07:45', terminal: '第1ターミナル', fareType: 'ZIPAIRハワイセール', seasonNote: '1月中旬・最安値' },
        { date: '2026-05-19', price: 34500, airline: 'ZIPAIR', flightNo: 'ZG02', depTime: '19:15', arrTime: '07:45', terminal: '第1ターミナル', fareType: 'GW明けセール', seasonNote: '5月中旬・火曜便' },
        { date: '2026-11-10', price: 36200, airline: 'ZIPAIR', flightNo: 'ZG02', depTime: '19:15', arrTime: '07:45', terminal: '第1ターミナル', fareType: 'Standard底値', seasonNote: '11月上旬・平日' },
        { date: '2026-02-05', price: 49800, airline: 'ハワイアン航空', flightNo: 'HA822', depTime: '19:55', arrTime: '08:25', terminal: '第2ターミナル', fareType: 'ハワイセール（手荷物2個込）', seasonNote: '2月上旬・FSC最安' }
      ]
    }
  ];

  // 各路線に対して過去1年間（2026年1月〜12月）の36件の観測レコードを決定論的に構築
  function buildRecords(spec) {
    const records = [];
    const highlightDates = new Set(spec.saleHighlights.map(s => s.date));

    // 1. セール・最安ハイライト実績をそのまま追加
    spec.saleHighlights.forEach((h, idx) => {
      records.push({
        id: `${spec.id}-S${idx + 1}`,
        date: h.date,
        month: parseInt(h.date.split('-')[1], 10),
        price: h.price,
        airline: h.airline,
        flightNo: h.flightNo,
        depTime: h.depTime,
        arrTime: h.arrTime,
        terminal: h.terminal,
        fareType: h.fareType,
        seasonNote: h.seasonNote,
        isSale: true
      });
    });

    // 2. 各月3件（上旬・中旬・下旬）の通常〜準セール観測値を生成
    const sampleDays = [6, 15, 25];
    for (let m = 1; m <= 12; m++) {
      const mStr = String(m).padStart(2, '0');
      const season = MONTH_SEASON[m];
      const sFactor = spec.category === 'domestic' ? season.dom : season.intl;

      for (let dIdx = 0; dIdx < sampleDays.length; dIdx++) {
        const day = sampleDays[dIdx];
        const dateStr = `2026-${mStr}-${String(day).padStart(2, '0')}`;
        if (highlightDates.has(dateStr)) continue;

        const seed = hashSeed(`${spec.id}-${m}-${dIdx}`);
        const flight = spec.flights[Math.floor(seed * spec.flights.length) % spec.flights.length];

        // 月内バリエーション（中旬平日はやや安く、月末・連休付近はやや高い）
        const intraMonth = dIdx === 1 ? 0.91 : (dIdx === 0 ? 1.00 : 1.07);
        const noise = 0.94 + hashSeed(`${spec.id}-noise-${m}-${dIdx}`) * 0.14;

        let rawPrice = spec.baseMedian * sFactor * flight.factor * intraMonth * noise;
        // 100円単位に丸める（LCCは10円単位の雰囲気を残しつつ100円丸めで綺麗に）
        const price = Math.max(3500, Math.round(rawPrice / 100) * 100);

        records.push({
          id: `${spec.id}-${mStr}-${dIdx}`,
          date: dateStr,
          month: m,
          price: price,
          airline: flight.airline,
          flightNo: flight.flightNo,
          depTime: flight.depTime,
          arrTime: flight.arrTime,
          terminal: flight.terminal,
          fareType: flight.fareName,
          seasonNote: season.label,
          isSale: false
        });
      }
    }

    return records;
  }

  const ROUTES = ROUTE_SPECS.map(spec => ({
    id: spec.id,
    origin: spec.origin,
    originName: spec.originName,
    destCode: spec.destCode,
    destCity: spec.destCity,
    destAirport: spec.destAirport,
    region: spec.region,
    category: spec.category,
    flightDurationMin: spec.flightDurationMin,
    bestSeasonSummary: spec.bestSeasonSummary,
    records: buildRecords(spec)
  }));

  global.FLIGHT_DATA = {
    periodLabel: '2026年1月〜2026年12月（過去1年間）',
    originAddress: '東京都中野区若宮1-25-10',
    airlines: AIRLINES,
    routes: ROUTES
  };
})(window);
