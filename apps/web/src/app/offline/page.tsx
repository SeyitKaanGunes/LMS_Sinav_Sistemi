export default function OfflinePage() {
    return (
        <html lang="tr">
            <head>
                <meta charSet="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1" />
                <title>Offline - Mini LMS</title>
                <style>{`
          body {
            margin: 0;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            color: white;
            display: flex;
            align-items: center;
            justify-center;
            min-height: 100vh;
          }
          .container {
            text-align: center;
            padding: 2rem;
            max-width: 500px;
          }
          h1 {
            font-size: 3rem;
            margin-bottom: 1rem;
          }
          p {
            font-size: 1.25rem;
            opacity: 0.9;
            margin-bottom: 2rem;
          }
          .icon {
            font-size: 6rem;
            margin-bottom: 2rem;
          }
          button {
            background: white;
            color: #667eea;
            border: none;
            padding: 1rem 2rem;
            font-size: 1.1rem;
            font-weight: 600;
            border-radius: 0.5rem;
            cursor: pointer;
            transition: transform 0.2s;
          }
          button:hover {
            transform: scale(1.05);
          }
        `}</style>
            </head>
            <body>
                <div className="container">
                    <div className="icon">📡</div>
                    <h1>İnternet Bağlantısı Yok</h1>
                    <p>
                        İnternete bağlı değilsiniz. Lütfen bağlantınızı kontrol edin ve tekrar deneyin.
                    </p>
                    <button onClick={() => window.location.reload()}>
                        Yeniden Dene
                    </button>
                </div>
            </body>
        </html>
    );
}
