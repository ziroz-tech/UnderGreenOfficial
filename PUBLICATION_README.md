# UNDER GREEN 公式サイト 公開データ

GitHub Pages でそのまま公開できる構成です。PHP・データベース・ビルド処理は不要で、ファイルをリポジトリに置けば反映されます。

## ページの構成（上から順）

2026-11-24 に「ひと目でわかる → くわしく見たい人は開いて見る」の順に組み直した（オーナー「パット見たい人に情報が届き、より詳しく見たい人にはより詳しく見れる」）。前の構成は「以前の構成に戻す」を参照。

1. 読み込み画面 … 光るレタスが育ちながら 000%→100%（2回目以降の訪問は短縮）
2. トップ … ブラウザ栽培デモ（`official-demo.html`）が背景で動いている。「栽培をはじめる」かデモ部分のクリックで全画面で遊べる。「サイトを見る」か Esc で戻る。「PVを見る」で GAME の PV を画面のまん中で再生
3. GAME（ひと目でわかる）… ゲームプレイ PV と、見どころ4つ（短い映像・1行・「詳しく見る」で SYSTEM のその項目を開く。`overview,highlight` 行）
4. STORY … 大きな3行（`world,lead`）と「下層：鉄の森」の紹介。本文（プロローグの文＋世界観）は「物語をもっと読む」を開くと出る
5. SYSTEM（くわしく）… 機能紹介 8 項目。右の一覧で選ぶ。映像が複数ある項目は、画面下のサムネイル・矢印・画面のクリックで切り替えられる
6. CHARACTERS … 人物（Godot 版の立ち絵）
7. INFO … 開発の様子の一文、遊ぶ・応援する（リンク）、イベント出展履歴、メディア掲載とプレスキットへの案内、アニメ PV「求人案内動画編」。クレジット（`credits.csv`）は「クレジットを見る」を開くと出る
8. CONTACT … 公式X と、3D のサポートロボット（Godot 版のモデル。クリックで反応）

メニューの並びは `site-content.csv` の `header,nav` の `order` 列の順で、見出しの番号（01〜07）もその順に自動で振られます。`meta` 列にはセクションの id（`world` など）か、別ページの場所（`press/` など。`/` か `.` を含むと別ページ扱い）を書きます。

### 栽培デモのモデル

栽培デモのサポートロボット・栽培ポッド・レタスは Godot 版（本編）のモデルです（`godot-models.js`、`site/models/`）。本編の anime_tv の見た目（光と影の2段・紺色の輪郭線）に寄せ、ロボットは本編のクリップ（待機・歩き・作業・喜び）、ポッドは起動・浮遊・停止、レタスは本編と同じ成長の形キーで育ちます。読み込めなかったときは、以前の仮モデルのまま動きます。

便利な URL:

- `…/UnderGreenOfficial/#play` … 開いてすぐ栽培デモを全画面で始める
- `…/UnderGreenOfficial/?skipIntro` … 読み込み画面を省く
- `…/UnderGreenOfficial/#characters` など … 各セクションへ直接移動

### プレスキット（press/）

報道・メディア・配信者向けの素材ページ（`…/UnderGreenOfficial/press/`）。公式サイトのメニューの 08 PRESS として、トップページとは別のページになっている（MEDIA 欄の「PRESS KIT」とフッターからもリンク）。ヘッダー・メニュー・カーソルのロボットはトップページと同じ見た目で、メニューは同じ `header,nav` 行から作る（見た目を変えるときは `site/site.css` と `press/press.css` の両方を直す）。ヘッダーの下に、ページ内の目次（作品概要〜開発者）が付いてくる。
作品概要・紹介文（コピーボタン付き）・トレーラーとゲーム画面の短い映像・スクリーンショット・ロゴ・キービジュアル・人物の透過PNG・開発者とクレジットを載せ、画像一式は ZIP で保存できる。「ファクトシートを印刷・PDF保存」で A4 2枚の概要が印刷できる。

- 文章は `site-content.csv` の `press` 行（作品概要は `press,fact`）。主な特徴・人物名・出展履歴・クレジットはサイトと同じ行を使う
- 画像・ZIP・`press/assets.json` は、サイトの外の `press-kit/build_press.py` で作る（使い方は `press-kit/README.md`）

## 中身の差し替え（site-content.csv）

文章・画像・動画はほぼすべて `site-content.csv` で変えられます。列は `section,key,type,order,text,subtext,body,note,src,alt,href,mediaType,meta` です。

- 見出しの2行目（緑色の部分）は `subtext` 列
- 画像を複数並べるときは `src` を `|` で区切る（例：`a.mp4|b.webp|c.webp`）。動画と画像は混ぜてよい
- 動画（.mp4）は、同じ場所に同じ名前の `.jpg` があれば読み込み中の表紙に使われる（例：`site/media/grow-seed.mp4` と `site/media/grow-seed.jpg`）
- 機能紹介と STORY の映像は、iGi 応募用 PV の素材（`D:/UnderGreen/PV/igi_pv/footage/`、今のゲームを 1600×900 で撮ったもの）から切り出した 1280 幅の無音の mp4（2026-11-24）
- `note` 列は機能紹介では画像ごとのキャプション（`|` 区切り）
- 日本語と同じことを英語で言い直す小さな札は付けない（2026-11-13 オーナー「同じことを英語で言っているようなサブラベルはサイトから削除」）。ボタン・人物の肩書き・出展履歴・リンク・プレスキットの見出しの英語の札は、このとき外した。2026-11-24 には英語だけの飾りの小さい文字（トップの UNLICENSED SIGNAL・PC / STEAM・LIVE — RUNNING…・SCROLL TO DESCEND、読み込み画面とプロローグの ARCHIVE…、見出しの「WORLD // ARCHIVE 01」などの飾り、FEATURE 01・CAM //・FILE 01 / 08・DRAFT PROFILE・右端の深さの札）と、STORY の数字の囲み（80% など）も外した（オーナー「こういったサブテキストも削除」）。見出しの上はメニューと同じ「01 STORY」の形

主なキー:

| section,key | 内容 |
| --- | --- |
| `hero.*` | トップのキャッチ（`tagline`）、ジャンル、ボタンの文言 |
| `pv.video` / `pv.note` | GAME の先頭のゲームプレイ PV と注意書き。`src` に「動画|表紙画像」。行を消すと PV の枠ごと非表示 |
| `overview.highlight` | GAME の見どころ（4つ）。`text` 見出し・`body` 1行・`src` 短い映像・`meta` は「詳しく見る」で開く SYSTEM の項目の番号 |
| `trailer.video` / `trailer.heading` | INFO の中のアニメ PV「求人案内動画編」と、その枠の見出し。行を消すと枠ごと非表示 |
| `system.feature01`〜 | 機能紹介（いまは 8 項目） |
| `world.lead` / `world.paragraph` / `world.background` / `world.forest` | STORY の大きな3行、「もっと読む」の中の本文（`intro.line` のプロローグの文が先に入る）、背景動画、「鉄の森」の紹介（`text` 地名・`body` 紹介の文・`src` 映像） |
| `characters.<id>` | 人物。`src` は `site/img/people/` の立ち絵（背景を抜いた画像） |
| `play.event` | 出展履歴。`meta` に年（空欄なら上の行と同じ年） |
| `play.link` | 「遊ぶ・応援する」の欄。**`href` に URL を入れると「OPEN ↗」のリンクになる**。空欄の間は `note` の文言（COMING SOON） |
| `media.*` | 掲載情報の切り抜き |
| `contact.channel` | 公式X の URL（ページ内の X リンクはすべてここから） |
| `contact.visitorLine` | 一番下のロボットのセリフ（訪問者の番号）。`{n}` に番号が入る。ページを開くたびに数が 1 つ増える。総数は https://ug-visitors.ziroz-tech.workers.dev/ で見られる（開いても増えない） |
| `contact.visitorCounter` | 訪問者カウンターの数え係（Cloudflare Workers）の URL。消すとカウンターは止まり、いつものひとことに戻る。数の確認・書き換えは `visitor-counter/README.md` |

### 旧HTML版を公開したら

`site-content.csv` の次の行の `href` 列（右から3番目）に URL を入れるだけで、PLAY 欄にリンクが出ます。

```
play,link,link,70,旧HTML版 UNDER GREEN,,ブラウザ向けに開発していた旧バージョンを、無料で公開する予定です。,COMING SOON,,,https://（公開先のURL）,,
```

Steam のストアページができたら、`play,link,…,80,Steam ストアページ,…` の行に同じように URL を入れてください。

## ファイル

- `index.html` … 公式サイト（入口）
- `site/site.css`・`site/site.js` … サイトの見た目と動き
- `press/` … プレスキット（`index.html`・`press.css`・`press.js`、素材は `files/`、一覧用の小さい画像は `thumbs/`）
- `site/robot.js` … CONTACT の 3D サポートロボット。見る人が最初の画面（栽培デモ）から下へ進んだら、スクロールが止まっている間に少しずつ準備する（ここに来たときに止まらないように）。初回の描画が重くなる「本物の影」と「透ける液体の屈折」は使わず、床に描いた柔らかい影で代用
- `godot-models.js`・`site/models/` … Godot 版のモデル（ロボット・ポッド・レタス。Web 用に軽くしたもの）。サイトとデモで共用
- `site/vendor/` … 外部ライブラリ（Lenis：なめらかなスクロール／three.js r160 の GLTF 読み込み・スキンの複製）
- `site/img/` … ロゴ・立ち絵・画面写真・共有用画像（`og.jpg`）
- `site/media/` … Godot 版のゲーム映像（720p・無音）と PV
- `site/audio/` … SOUND ボタンで流す環境音
- `official-demo.html` ほか（`game.js`・`farm3d.js`・`styles.css` など）… ブラウザ栽培デモ本体
- `site-content.csv`・`credits.csv` … サイトの中身

ブラウザの自動再生制限のため、音はヘッダーの SOUND ボタンを押すまで鳴りません。栽培デモを始めるとデモの音も一緒に鳴ります（SOUND を OFF にすると止まります）。

## 以前の構成に戻す

2026-11-24 に組み直す前の構成は、GitHub のタグ `site-2026-11-24-full` に残してある（PV・8 項目の機能紹介・鉄の森までは入った版で、プロローグ・流れる帯・PLAY / MEDIA・TRAILER・CREDITS が別々のセクションだったもの）。

- 見るだけ：GitHub の画面でタグ `site-2026-11-24-full` を選ぶ（https://github.com/ziroz-tech/UnderGreenOfficial/tree/site-2026-11-24-full ）
- 公開しているサイトをその構成に戻す（このフォルダで）：

```
git checkout site-2026-11-24-full -- .
git commit -m "2026-11-24 の構成に戻す"
git push origin main
```

  戻したあとに足したファイルは消えずに残るので、気になるときは `git status` で見て消す。

## 手元での確認

CSV を読み込むため、ファイルを直接開く（`file://`）のではなくローカルサーバー経由で開いてください。

```
python -m http.server 8777
```

を実行して `http://127.0.0.1:8777/` を開きます。
