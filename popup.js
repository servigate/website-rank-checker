const api = typeof browser !== 'undefined' ? browser : chrome;

document.addEventListener('DOMContentLoaded', () => {
  const domainInput = document.getElementById('domain');
  const keywordInput = document.getElementById('keyword');
  const countrySelect = document.getElementById('country');
  const checkBtn = document.getElementById('checkBtn');
  const resultDiv = document.getElementById('result');

  // Auto-fill current tab domain
  api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0] && tabs[0].url && tabs[0].url.startsWith('http')) {
      try {
        const url = new URL(tabs[0].url);
        domainInput.value = url.hostname.replace(/^www\./, '');
      } catch (e) {}
    }
  });

  checkBtn.addEventListener('click', () => {
    const rawDomain = domainInput.value.trim().toLowerCase();
    const keyword = keywordInput.value.trim();
    const googleDomain = countrySelect.value;

    if (!rawDomain || !keyword) {
      showResult('Please enter both domain and keyword.', '#fee2e2', '#fca5a5');
      return;
    }

    const cleanDomain = rawDomain.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];

    checkBtn.disabled = true;
    checkBtn.innerText = 'Checking...';
    showResult('Searching top 100 results...', '#eff6ff', '#bfdbfe');

    const searchUrl = `https://www.${googleDomain}/search?q=${encodeURIComponent(keyword)}&num=100`;

    api.tabs.create({ url: searchUrl, active: false }, (tab) => {
      const tabId = tab.id;

      const listener = (updatedTabId, changeInfo) => {
        if (updatedTabId === tabId && changeInfo.status === 'complete') {
          api.tabs.onUpdated.removeListener(listener);

          api.scripting.executeScript({
            target: { tabId: tabId },
            func: scrapeGoogleRank,
            args: [cleanDomain]
          }, (injectionResults) => {
            api.tabs.remove(tabId);
            checkBtn.disabled = false;
            checkBtn.innerText = 'Check Website Rank';

            if (api.runtime.lastError || !injectionResults || !injectionResults[0]) {
              showResult('Error reading search results. Try again or check for CAPTCHA.', '#fee2e2', '#fca5a5');
              return;
            }

            const data = injectionResults[0].result;
            if (data.captcha) {
              showResult('CAPTCHA detected! Open search engine once and solve it.', '#fef3c7', '#fcd34d');
            } else if (data.position > 0) {
              showResult(
                `<strong>Rank Found: #${data.position}</strong><br><small style="word-break:break-all;">URL: ${data.url}</small>`,
                '#dcfce7',
                '#86efac'
              );
            } else {
              showResult(`<strong>Not Found</strong> in Top 100 results for "${keyword}".`, '#f3f4f6', '#d1d5db');
            }
          });
        }
      };

      api.tabs.onUpdated.addListener(listener);
    });
  });

  function showResult(html, bg, border) {
    resultDiv.style.display = 'block';
    resultDiv.style.backgroundColor = bg;
    resultDiv.style.borderColor = border;
    resultDiv.innerHTML = html;
  }
});

function scrapeGoogleRank(targetDomain) {
  if (document.body.innerText.includes('unusual traffic from your computer network')) {
    return { captcha: true };
  }

  const searchBlocks = document.querySelectorAll('div.g');
  let rank = 0;

  for (let i = 0; i < searchBlocks.length; i++) {
    const link = searchBlocks[i].querySelector('a[href^="http"]');
    if (!link) continue;

    const href = link.href;
    if (href.includes('google.com/search') || href.includes('webcache.googleusercontent')) continue;

    rank++;
    try {
      const hostname = new URL(href).hostname.replace(/^www\./, '').toLowerCase();
      if (hostname === targetDomain || hostname.endsWith('.' + targetDomain)) {
        return { position: rank, url: href, captcha: false };
      }
    } catch (e) {}
  }

  return { position: -1, url: null, captcha: false };
}
