import https from 'https';
import { YouTubeVideoSuggestion } from '@coach/shared';

export class YouTubeService {
  /**
   * Fetches top relevant YouTube tutorial videos for a concept without needing an API key.
   */
  public static async searchVideos(query: string, limit = 3): Promise<YouTubeVideoSuggestion[]> {
    const cleanQuery = `${query} tutorial explained`.trim();
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(cleanQuery)}`;

    return new Promise((resolve) => {
      const req = https.get(
        url,
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          maxHeaderSize: 65536,
          timeout: 6000
        },
        (res) => {
          let html = '';
          res.on('data', (chunk) => {
            html += chunk;
          });
          res.on('end', () => {
            try {
              const match = html.match(/var ytInitialData = (\{.*?\});<\/script>/);
              if (!match) return resolve([]);

              const data = JSON.parse(match[1]);
              const sections =
                data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];

              let items: any[] = [];
              for (const sec of sections) {
                if (sec?.itemSectionRenderer?.contents) {
                  items = sec.itemSectionRenderer.contents;
                  break;
                }
              }

              const videos: YouTubeVideoSuggestion[] = items
                .filter((c) => c.videoRenderer && c.videoRenderer.videoId)
                .slice(0, limit)
                .map((c) => {
                  const v = c.videoRenderer;
                  const thumbs = v.thumbnail?.thumbnails || [];
                  const bestThumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
                  return {
                    videoId: v.videoId,
                    title: v.title?.runs?.[0]?.text || 'Tutorial Video',
                    channel: v.ownerText?.runs?.[0]?.text || 'YouTube',
                    duration: v.lengthText?.simpleText || 'Video',
                    thumbnail: bestThumb
                  };
                });

              resolve(videos);
            } catch {
              resolve([]);
            }
          });
        }
      );

      req.on('error', () => resolve([]));
      req.on('timeout', () => {
        req.destroy();
        resolve([]);
      });
    });
  }
}
