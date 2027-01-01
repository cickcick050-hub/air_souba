/**
 * 羽田・成田発着 全主要航空会社（FSC / MCC / LCC）予約メタデータマスタ
 */
(function (global) {
  'use strict';

  function fsc(code, label, url, baggage, tips) {
    return {
      code,
      type: 'FSC',
      label,
      url,
      baggageNote: baggage || '受託手荷物23kg無料・機内食付き',
      paymentFee: '無料（クレジットカード等）',
      checkinDeadline: { domestic: 20, international: 60 },
      bookingTips: tips
    };
  }

  function lcc(code, label, url, baggage, paymentFee, checkinIntl, tips) {
    return {
      code,
      type: 'LCC',
      label,
      url,
      baggageNote: baggage || '機内持込7kg無料 / 受託手荷物は別途オプション',
      paymentFee: paymentFee || '決済手数料 約600〜1,000円/人',
      checkinDeadline: { domestic: 30, international: checkinIntl || 50 },
      bookingTips: tips
    };
  }

  const AIRLINES = {
    // ===== 日本の航空会社 =====
    'ANA': fsc('NH', 'フルサービスキャリア', 'https://www.ana.co.jp/',
      '受託手荷物込み（国内20kg / 国際23kg×2）・座席指定無料',
      [
        '毎月29日「ANAにキュン！」や不定期の「国内線/国際線タイムセール」が最安値の狙い目です。',
        '国内線は75日前までの「ANA SUPER VALUE 75」、国際線は早期割引運賃（Value）が割安です。',
        '羽田第2ターミナル（国内・一部国際）および成田第1ターミナル発着で乗換もスムーズです。'
      ]),
    'JAL': fsc('JL', 'フルサービスキャリア', 'https://www.jal.co.jp/',
      '受託手荷物込み（国内20kg / 国際23kg×2）・座席指定無料',
      [
        '不定期開催の「JAL国内線/国際線タイムセール」が年間最安値の狙い目です。',
        '通常時は国内線「スペシャルセイバー」、国際線「Special Saver」を早期予約するのが鉄則です。',
        '羽田第1ターミナル（国内）/ 第3ターミナル（国際）、成田第2ターミナル発着です。'
      ]),
    'スカイマーク': {
      code: 'BC', type: 'MCC', label: '中堅航空会社（MCC）', url: 'https://www.skymark.co.jp/',
      baggageNote: '受託手荷物20kg無料・事前座席指定無料', paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 },
      bookingTips: [
        '搭乗3日前まで買える割引運賃「いま得」や45日前までの「たす得」が狙い目です。',
        '羽田第1ターミナル発着ながらLCCに近い価格帯で手荷物20kg無料のためコスパ抜群です。'
      ]
    },
    'AIRDO': {
      code: 'HD', type: 'MCC', label: '中堅航空会社（MCC）', url: 'https://www.airdo.jp/',
      baggageNote: '受託手荷物20kg無料・座席指定無料', paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 },
      bookingTips: [
        '不定期開催の「DOセール」や75日前予約の「AIRDOスペシャル75」が最安です。',
        '羽田第2ターミナル発着。ANA共同運航便でもAIRDO公式サイトの方が安い傾向があります。'
      ]
    },
    'ソラシドエア': {
      code: '6J', type: 'MCC', label: '中堅航空会社（MCC）', url: 'https://www.solaseedair.jp/',
      baggageNote: '受託手荷物20kg無料・座席指定無料', paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 },
      bookingTips: [
        '「ソラシドスペシャル（タイムセール）」では羽田〜九州・沖縄線が破格値で登場します。',
        '通常時は「バーゲン75 / 60」を公式サイトで早期購入するのが最もお得です。'
      ]
    },
    'スターフライヤー': {
      code: '7G', type: 'MCC', label: '中堅航空会社（MCC）', url: 'https://www.starflyer.jp/',
      baggageNote: '受託手荷物20kg無料・座席指定無料', paymentFee: '無料',
      checkinDeadline: { domestic: 20, international: 60 },
      bookingTips: [
        '75日前・55日前予約の「そら旅75 / 55」や不定期タイムセールが狙い目です。',
        '全席レザーシート・USB電源付きで快適性が高く、20kg手荷物預けも無料です。'
      ]
    },
    'Peach': lcc('MM', '格安航空会社（LCC）', 'https://www.flypeach.com/',
      '機内持込7kg無料 / 受託手荷物20kgは別途約2,000〜3,800円', '支払手数料 約640円/人', 50,
      [
        '毎月開催の「国内・国際線セール」が最安値。成田は第1ターミナル、羽田国際線は第3ターミナル発着です。',
        '最安の「ミニマム」運賃は手荷物・座席指定別。必要に応じて「スタンダード」と比較してください。'
      ]),
    'ジェットスター': lcc('GK', '格安航空会社（LCC）', 'https://www.jetstar.com/jp/ja/home',
      '機内持込7kg無料 / 受託手荷物15〜20kgは別途約2,200〜5,500円', '支払手数料 約650円/人', 45,
      [
        '毎週金曜の「スーパースターセール」や「Club Jetstar」先行セールで最安値が出ます。',
        '成田第3ターミナル発着（第2T駅から連絡通路徒歩15分）。機内持込7kgの計量が厳格です。'
      ]),
    'スプリング・ジャパン': lcc('IJ', '格安航空会社（LCC）', 'https://jp.ch.com/',
      '機内持込7kg無料 / 受託手荷物は別途約2,000〜4,000円', '支払手数料 約440〜600円/人', 45,
      [
        '毎月7日頃の「737セール」で成田〜国内線・中国線が破格値になります。成田第3ターミナル発着。',
        '公式サイト（JALグループ傘下）からの直接予約が最安です。'
      ]),
    'ZIPAIR': lcc('ZG', '中長距離LCC（JAL系）', 'https://www.zipair.net/ja',
      '機内持込7kg無料 / 受託手荷物30kg等は別途オプション（約3,500〜7,500円）', '無料（クレカ決済）', 60,
      [
        '燃油サーチャージが無料（0円）のため、ハワイ・北米・東南アジア・ソウル線で圧倒的最安になりやすいです。',
        '夏/冬ダイヤ発売直後と不定期タイムセールが底値。成田第1ターミナル発着・機内Wi-Fi無料です。'
      ]),

    // ===== 東アジア =====
    '大韓航空': fsc('KE', '韓国FSC', 'https://www.koreanair.com/', '受託手荷物23kg無料・機内食付き',
      ['羽田〜金浦や成田〜仁川/釜山を運航。公式サイト・Skyscannerで早期割引を比較するのがおすすめです。']),
    'チェジュ航空': lcc('7C', '韓国LCC', 'https://www.jejuair.net/ja/main/base/index.do',
      '機内持込10kg無料 / 受託15kgは別途約3,500円', '無料（公式サイト）', 50,
      ['年2回の「JJIMセール」や毎月のプロモーションが底値。成田第3ターミナル発着です。']),
    'ジンエアー': lcc('LJ', '韓国LCC（大韓航空系）', 'https://www.jinair.com/',
      '受託手荷物15kg無料＋機内持込10kg無料（基本運賃込み）', '無料', 50,
      ['基本運賃に受託15kgが無料で含まれる高コスパLCC。成田第1ターミナル発着、年2回の「ジンマーケット」が狙い目。']),
    'エアプサン': lcc('BX', '韓国LCC', 'https://jp.airbusan.com/',
      '機内持込10kg無料 / 受託15kgは運賃種別による', '無料', 50,
      ['成田〜釜山直行便を運航。毎月の「FLY&SALE」で片道1万円前後の最安値が出ます。']),
    'エバー航空': fsc('BR', '台湾FSC', 'https://www.evaair.com/ja-jp/index.html', '受託手荷物23kg無料・機内食付き',
      ['羽田〜松山・成田〜桃園/高雄を運航。閑散期（1月・6月・11月）の早期割引が狙い目です。']),
    'チャイナエアライン': fsc('CI', '台湾FSC', 'https://www.china-airlines.com/jp/jp', '受託手荷物23kg無料・機内食付き',
      ['成田〜台北/高雄、羽田〜松山を運航。公式サイトの季節プロモーション運賃がお得です。']),
    'タイガーエア台湾': lcc('IT', '台湾LCC', 'https://www.tigerairtw.com/jp/',
      '機内持込10kg無料 / 受託20kgは別途約3,800円', '決済手数料 約1,000円前後', 45,
      ['羽田早朝便・成田発で台北・高雄へ運航。セール時は片道1万円台前半が出ます。']),
    'キャセイパシフィック': fsc('CX', '香港FSC', 'https://www.cathaypacific.com/cx/ja_JP.html', '受託手荷物23kg無料・機内食付き',
      ['羽田・成田〜香港を1日複数便運航。公式サイトの期間限定プロモーションコードが狙い目です。']),
    '香港エクスプレス': lcc('UO', '香港LCC（キャセイ系）', 'https://www.hkexpress.com/ja/',
      '身の回り品7kgまで（キャリー持込・受託は別途有料）', '無料〜約800円', 60,
      ['羽田第3T深夜/早朝便・成田第2T昼便を運航。フラッシュセールで諸税込1万円台が出ます。']),
    'グレーターベイ航空': lcc('HB', '香港LCC', 'https://www.greaterbay-airlines.com/jp/ja_jp.html',
      '機内持込7kg無料 / 受託20kgは別途オプション', '無料', 60,
      ['成田第2T〜香港線を運航。不定期セールで諸税込1万円台後半が狙えます。']),
    'マカオ航空': fsc('NX', 'マカオFSC', 'https://www.airmacau.com.mo/', '受託手荷物20〜25kg無料・機内食付き',
      ['成田第2T〜マカオ直行便を運航。公式サイトの早割やTrip.comの割引運賃が狙い目です。']),
    '春秋航空': lcc('9C', '中国LCC', 'https://jp.ch.com/',
      '機内持込7kg無料 / 受託手荷物は別途オプション', '無料〜約600円', 45,
      ['羽田第3T深夜便・成田第3Tから上海へ運航。公式サイトやTrip.comで1万円台が出ます。']),
    '中国東方航空': fsc('MU', '中国FSC', 'https://jp.ceair.com/', '受託手荷物23kg×2無料・機内食付き',
      ['FSCながら受託23kg×2個込みでLCC並みの価格が出る穴場キャリア。Trip.comや公式サイトで比較推奨。']),
    '中国国際航空': fsc('CA', '中国FSC', 'https://www.airchina.jp/', '受託手荷物23kg×2無料・機内食付き',
      ['羽田・成田〜北京直行便を運航。オフシーズンは手荷物2個込みで非常にリーズナブルです。']),
    '中国南方航空': fsc('CZ', '中国FSC', 'https://www.csair.com/jp/', '受託手荷物23kg×2無料・機内食付き',
      ['羽田〜北京大興・広州、成田〜大連等へ直行便を運航。公式サイト・Trip.comで安値が出やすいです。']),
    '山東航空': fsc('SC', '中国FSC', 'https://www.sda.cn/', '受託手荷物23kg無料・機内食付き',
      ['成田〜青島直行便を運航。比較サイト（Skyscanner / Trip.com）で最安日を探すのがおすすめです。']),
    'MIATモンゴル航空': fsc('OM', 'モンゴルFSC', 'https://www.miat.com/', '受託手荷物23kg無料・機内食付き',
      ['成田第2T〜ウランバートル直行便。オフシーズン（春・秋・冬）は夏より大幅に安くなります。']),

    // ===== 東南アジア・南アジア =====
    'セブパシフィック航空': lcc('5J', 'フィリピンLCC', 'https://www.cebupacificair.com/ja-JP/',
      '機内持込7kg無料 / 受託20kgは別途約4,000円', '無料〜約800円', 60,
      ['「ペソセール」で成田〜マニラ・セブ島が諸税込1万円台前半になります。成田第2T発着。']),
    'フィリピン航空': fsc('PR', 'フィリピンFSC', 'https://www.philippineairlines.com/ja-jp', '受託手荷物23kg×2無料・機内食付き',
      ['羽田〜マニラ、成田〜マニラ・セブ島直行便を運航。オフシーズンセールはLCC＋荷物代並みに安くなります。']),
    'タイ国際航空': fsc('TG', 'タイFSC', 'https://www.thaiairways.com/ja_JP/index.page', '受託手荷物23〜30kg無料・機内食付き',
      ['羽田・成田〜バンコク直行便。羽田深夜00:20発は前日終電で楽々搭乗でき、雨季プロモが底値です。']),
    'タイ・エアアジアX': lcc('XJ', 'タイ中長距離LCC', 'https://www.airasia.com/ja/jp',
      '機内持込7kg無料 / 受託20kgは別途約5,500円', '決済手数料 約1,000円前後', 60,
      ['「BIGセール」等で成田第2T〜バンコク（ドンムアン）が2万円前後になります。']),
    'ベトジェットエア': lcc('VJ', 'ベトナムLCC', 'https://www.vietjetair.com/ja',
      '機内持込7kg無料 / 受託20kgは別途約4,800円', '決済手数料 約1,000円前後', 50,
      ['毎週金曜等の「0円航空券セール（諸税別）」で成田第2T〜ホーチミン/ハノイが2万円前後になります。']),
    'ベトナム航空': fsc('VN', 'ベトナムFSC', 'https://www.vietnamairlines.com/jp/ja/home', '受託手荷物23kg無料・機内食付き',
      ['成田〜ダナン（唯一の直行便）・ハノイ・ホーチミン、羽田〜ハノイを運航。公式サイト早割が狙い目。']),
    'シンガポール航空': fsc('SQ', 'シンガポールFSC', 'https://www.singaporeair.com/ja_JP/jp/home', '受託手荷物25kg無料・機内食付き',
      ['「SQワンダーラスト」セールで羽田・成田〜シンガポール/ロサンゼルスが大幅割引になります。']),
    'スクート': lcc('TR', 'シンガポールLCC', 'https://www.flyscoot.com/jp',
      '機内持込10kg無料 / 受託20kgは別途約4,000〜5,500円', '無料（一部決済除く）', 60,
      ['火曜セールで成田第1T〜台北・シンガポール・バリ島方面が大幅割引。機内持込10kg無料が魅力。']),
    'エアアジアX': lcc('D7', 'マレーシア中長距離LCC', 'https://www.airasia.com/ja/jp',
      '機内持込7kg無料 / 受託20kgは別途約5,500円', '決済手数料 約1,000円前後', 60,
      ['羽田第3T・成田第2T〜クアラルンプール直行便およびバリ島経由便を運航。「BIGセール」が底値です。']),
    'マレーシア航空': fsc('MH', 'マレーシアFSC', 'https://www.malaysiaairlines.com/jp/ja.html', '受託手荷物20〜30kg無料・機内食付き',
      ['成田第2T〜クアラルンプール直行便。「MHタイムセール」は荷物込みで非常に高コスパです。']),
    'ガルーダ・インドネシア航空': fsc('GA', 'インドネシアFSC', 'https://www.garuda-indonesia.com/jp/ja/index', '受託手荷物30kg無料・機内食付き',
      ['成田第1T〜バリ島（唯一の直行便）・羽田〜ジャカルタ直行便を運航。受託30kg込みでリゾート旅に最適。']),
    'エア・インディア': fsc('AI', 'インドFSC', 'https://www.airindia.com/', '受託手荷物23kg×2無料・機内食付き',
      ['羽田第3T〜デリー直行便を運航。日系2社より手頃な運賃がオフシーズンに出やすいです。']),
    'スリランカ航空': fsc('UL', 'スリランカFSC', 'https://www.srilankan.com/ja_jp/jp', '受託手荷物30kg無料・機内食付き',
      ['成田第2T〜コロンボ直行便を運航。オフシーズン（5〜6月・10〜11月）の公式サイト特割が狙い目。']),

    // ===== ヨーロッパ =====
    'ブリティッシュ・エアウェイズ': fsc('BA', '英国FSC', 'https://www.britishairways.com/travel/home/public/ja_jp/', '受託手荷物23kg無料（Basicは別）・機内食付き',
      ['羽田第3T〜ロンドン直行便。1〜2月・11月の欧州オフシーズンセールが底値です。']),
    'エールフランス': fsc('AF', '仏国FSC', 'https://wwws.airfrance.co.jp/', 'Standardは受託23kg無料（Lightは機内持込のみ）',
      ['羽田第3T〜パリ直行便（朝便・夜便）。冬期（1〜2月）と11月のタイムセールが狙い目です。']),
    'ルフトハンザドイツ航空': fsc('LH', 'ドイツFSC', 'https://www.lufthansa.com/jp/ja/homepage', 'Classicは受託23kg無料（Lightは別）・機内食付き',
      ['羽田第3T〜フランクフルト・ミュンヘン直行便。冬期オフシーズンに欧州各都市へ最安クラスが出ます。']),
    'ITAエアウェイズ': fsc('AZ', 'イタリアFSC', 'https://www.ita-airways.com/ja_jp', 'Classicは受託23kg無料（Lightは別）・機内食付き',
      ['羽田第3T〜ローマ唯一の直行便を運航。1〜2月・11月のイタリアセールが年間最安値の狙い目です。']),
    'フィンエアー': fsc('AY', '北欧FSC', 'https://www.finnair.com/jp-ja', 'Classicは受託23kg無料（Lightは別）・機内食付き',
      ['羽田・成田〜ヘルシンキ直行便。欧州乗継の要であり、1〜2月・11月の北欧セールが非常にお得です。']),
    'スイス国際航空': fsc('LX', 'スイスFSC', 'https://www.swiss.com/jp/ja/homepage', 'Classicは受託23kg無料（Lightは別）・機内食付き',
      ['成田第1T〜チューリッヒ直行便を運航。冬〜初春・11月の早期購入が狙い目です。']),
    'オーストリア航空': fsc('OS', 'オーストリアFSC', 'https://www.austrian.com/jp/ja/homepage', 'Classicは受託23kg無料（Lightは別）・機内食付き',
      ['成田第1T〜ウィーン直行便（季節運航含む）。中欧・東欧旅行の玄関口として便利です。']),
    'イベリア航空': fsc('IB', 'スペインFSC', 'https://www.iberia.com/jp/', 'Optimal以上は受託23kg無料（Basicは別）・機内食付き',
      ['成田第2T〜マドリード唯一の直行便を運航。1〜2月・11月のオフシーズンに片道8万円台が出ます。']),
    'LOTポーランド航空': fsc('LO', 'ポーランドFSC', 'https://www.lot.com/jp/ja', 'Standardは受託23kg無料（Saverは別）・機内食付き',
      ['成田第1T〜ワルシャワ直行便（22時台発で仕事帰りでも搭乗可）。欧州線の中で最安クラスが出やすい穴場です。']),
    'ターキッシュエアラインズ': fsc('TK', 'トルコFSC', 'https://www.turkishairlines.com/ja-jp/', '受託手荷物23〜30kg無料・機内食付き',
      ['羽田第3T・成田第1T〜イスタンブール直行便（夜22時台発）。欧州・中東の乗継拠点としても破格値が出ます。']),

    // ===== 北米・中南米・ハワイ =====
    'ユナイテッド航空': fsc('UA', '米国FSC', 'https://www.united.com/ja/jp', '通常エコノミーは23kg×2無料（Basicは条件要確認）',
      ['羽田・成田からサンフランシスコ・LA・NY・シカゴ・ワシントン・デンバー・グアム・セブ島へ広範に運航。']),
    'デルタ航空': fsc('DL', '米国FSC', 'https://ja.delta.com/', 'Main Cabinは23kg×2無料（Basicは座席指定有料）',
      ['羽田第3Tからシアトル・アトランタ・ミネアポリス・LA・ホノルル等へ直行便を運航。']),
    'アメリカン航空': fsc('AA', '米国FSC', 'https://www.americanairlines.jp/', 'Main Cabinは23kg×2無料（Basicは条件要確認）',
      ['羽田第3T〜ダラス・LA・NYへ直行便を運航。1〜2月・11月の米国オフシーズンセールが狙い目。']),
    'ハワイアン航空': fsc('HA', 'ハワイFSC', 'https://www.hawaiianairlines.co.jp/', '受託手荷物23kg×2無料・機内食付き',
      ['羽田・成田〜ホノルル直行便。1月中旬〜2月・5月連休後・11月の「ハワイセール」が底値です。']),
    'エア・カナダ': fsc('AC', 'カナダFSC', 'https://www.aircanada.com/jp/ja/aco/home.html', 'Standardは受託23kg無料・機内食付き',
      ['羽田〜トロント、成田〜バンクーバー・モントリオール直行便。冬期オフシーズンの早割がお得です。']),
    'アエロメヒコ航空': fsc('AM', 'メキシコFSC', 'https://www.aeromexico.com/ja-jp', '受託手荷物23kg無料・機内食付き',
      ['成田第1T〜メキシコシティ直行便を運航。ANAと比べオフシーズンに割安運賃が出やすいです。']),

    // ===== オセアニア・リゾート =====
    'カンタス航空': fsc('QF', '豪州FSC', 'https://www.qantas.com/jp/ja.html', '受託手荷物30kg無料・機内食付き',
      ['羽田第3T〜シドニー・メルボルン、成田第2T〜ブリスベン直行便。5〜6月（豪州初冬）のセールが底値。']),
    'ニュージーランド航空': fsc('NZ', 'NZ FSC', 'https://www.airnewzealand.jp/', '受託手荷物23kg無料・機内食付き',
      ['成田第1T〜オークランド唯一の直行便。5〜6月（現地初冬）の公式サイトセールが年間最安です。']),
    'フィジー・エアウェイズ': fsc('FJ', 'フィジーFSC', 'https://www.fijiairways.com/ja-jp/', '受託手荷物23〜30kg無料・機内食付き',
      ['成田第2T〜ナンディ直行便（夜21時台発）。オフシーズンのリゾートセールで片道4〜5万円台が出ます。']),
    'エア タヒチ ヌイ': fsc('TN', 'タヒチFSC', 'https://jp.airtahitinui.com/', '受託手荷物23kg無料・機内食付き',
      ['成田第2T〜パペーテ唯一の直行便。雨季オフシーズン（1〜2月・5〜6月）の特別運賃が狙い目です。']),

    // ===== 中東・アフリカ =====
    'エミレーツ航空': fsc('EK', 'UAE FSC', 'https://www.emirates.com/jp/japanese/', '受託手荷物25〜30kg無料・機内食付き',
      ['羽田第3T（00:05発）・成田第2T（22:30発）〜ドバイ直行便。5〜6月・9〜10月の特別運賃が狙い目。']),
    'カタール航空': fsc('QR', 'カタールFSC', 'https://www.qatarairways.com/ja-jp/homepage.html', '受託手荷物25kg無料・機内食付き',
      ['羽田・成田〜ドーハ直行便（JAL共同運航含む）。不定期のグローバルセールが大幅割引です。']),
    'エティハド航空': fsc('EY', 'UAE FSC', 'https://www.etihad.com/ja-jp/', '受託手荷物23〜25kg無料・機内食付き',
      ['成田第1T〜アブダビ直行便。中東・欧州方面への乗継を含めオフシーズンに破格値が出やすいです。']),
    'エチオピア航空': fsc('ET', 'アフリカFSC', 'https://www.ethiopianairlines.com/jp', '受託手荷物23kg×2無料・機内食付き',
      ['成田第1T〜アディスアベバ（ソウル経由直通便）を運航。アフリカ各地への最安ゲートウェイです。']),
    'エジプト航空': fsc('MS', 'エジプトFSC', 'https://www.egyptair.com/', '受託手荷物23kg×2無料・機内食付き',
      ['成田第1T〜カイロ直行便（夜発）。中東・エジプト旅行で直行ならではの時短とコスパが魅力です。'])
  };

  global.AIRLINE_MASTER = AIRLINES;
})(window);
