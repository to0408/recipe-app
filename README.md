# 献立アプリ

自分用の献立アプリです。仕様は [SPEC.md](SPEC.md) を見てください。現在は段階0・1・2・4(Claudeで読み取って取り込む)までできています。

## PCのブラウザで動かす

1. このフォルダでターミナル(PowerShell)を開き、次を実行します(小さなWebサーバーが起動します)。

   ```
   python -m http.server 8000
   ```

2. ブラウザ(Chrome か Edge)で http://localhost:8000 を開きます。
3. 終わるときは、ターミナルで `Ctrl + C` を押します。

- データはそのブラウザの中に保存されます。ブラウザを変えると、データは別々になります。
- スマホで見たときに近い表示にしたいときは、`F12` →「デバイスのツールバー」(スマホの形のアイコン)を使ってください。

## スマホで使う(GitHub Pages で公開)

アプリは https://to0408.github.io/recipe-app/ に公開します(GitHub Pages)。公開されるのはコードだけで、レシピなどのデータは各スマホの中にあるので他人からは見えません。

**最初の1回だけ**
1. GitHub でこのリポジトリを開き、Settings → General のいちばん下「Change repository visibility」で Public にする。
2. Settings → Pages で、Source を「Deploy from a branch」、Branch を `main` と `/ (root)` にして Save。
3. 数分待って https://to0408.github.io/recipe-app/ を Android の Chrome で開き、メニュー(︙)→「ホーム画面に追加」(または「アプリをインストール」)。

**2回目から**: 変更を GitHub に保存(push)すれば、数分で公開中のアプリにも反映されます。スマホでは、アプリを一度閉じて開き直すと新しい版になります。

## テスト

サーバーを起動したまま http://localhost:8000/tests/test.html を開くと、作れる判定・書き出し/読み込み・Claudeからの取り込み・食材から探す・買い物リストのテスト結果が出ます(すべて「合格」になればOK)。

## アプリを更新したとき

`sw.js` の `VERSION` の数字を1つ上げてください。スマホに保存されている古いファイルが入れ替わります(新しいファイルを足したときは、`sw.js` の `FILES` にも追加します)。

## ファイル構成

| ファイル | 役割 |
| --- | --- |
| `index.html` | アプリの入口 |
| `manifest.webmanifest` | ホーム画面に追加したときの名前・アイコン・色 |
| `sw.js` | オフラインでも開けるようにする仕組み(Service Worker) |
| `icons/` | アプリのアイコン |
| `css/style.css` | 見た目 |
| `js/app.js` | タブと画面の切り替え |
| `js/db.js` | データ保存(IndexedDB) |
| `js/seed.js` | 初回に登録する材料・常備品 |
| `js/judge.js` | 作れる判定ロジック |
| `js/search.js` | 材料の検索(別名・ひらがな/カタカナ対応) |
| `js/util.js` | 共通の小道具 |
| `js/photo.js` | 写真の縮小と拡大表示 |
| `js/backup.js` | 書き出し/読み込みの形とチェック |
| `js/import.js` | Claudeへの依頼文と、返事(JSON)の読み取り(レシピ・在庫) |
| `js/shopping.js` | 買い物リストの出し入れ |
| `js/views/shopping.js` | 買い物リスト画面 |
| `js/views/` | 画面ごとのファイル |
| `tests/test.html` | 判定ロジック・書き出し/読み込みのテスト |
