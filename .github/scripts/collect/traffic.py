import os
import sys
import json
import requests
import pandas as pd

REPO = os.getenv('REPO')
TOKEN = os.getenv('STATS_TOKEN')
if not REPO or not TOKEN:
    sys.exit('❌ Missing REPO or STATS_TOKEN env var.')

HEADERS = {
    'Authorization': f'Bearer {TOKEN}',
    'Accept': 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
}
API_BASE = f'https://api.github.com/repos/{REPO}'


def fetch_api(url):
    resp = requests.get(url, headers=HEADERS, timeout=15)
    if resp.status_code != 200:
        raise RuntimeError(
            f'GitHub API {resp.status_code} ({url}): {resp.text[:200]}')
    return resp.json()


def merge_ledger(data, ledger_path, col_name):
    os.makedirs('ghrs-data', exist_ok=True)
    new_df = pd.DataFrame(data)
    if new_df.empty:
        return

    new_df['date'] = new_df['timestamp'].str[:10]
    new_df = new_df.rename(columns={'count': col_name})[
        ['date', col_name, 'uniques']]

    if os.path.exists(ledger_path):
        old_df = pd.read_csv(ledger_path)
        combined = pd.concat([old_df, new_df]).drop_duplicates(
            subset=['date'], keep='last'
        )
    else:
        combined = new_df
    combined.sort_values('date', ascending=False).to_csv(
        ledger_path, index=False)


if __name__ == '__main__':
    print('🤖 Pod 042: Executing Data Mining Protocol...')

    clones = fetch_api(f'{API_BASE}/traffic/clones')
    views = fetch_api(f'{API_BASE}/traffic/views')
    repo_info = fetch_api(API_BASE)
    referrers = fetch_api(f'{API_BASE}/traffic/popular/referrers')

    merge_ledger(clones.get('clones', []),
                 'ghrs-data/clones_ledger.csv', 'clones')
    merge_ledger(views.get('views', []), 'ghrs-data/views_ledger.csv', 'views')

    with open('raw_referrers.json', 'w', encoding='utf-8') as f:
        json.dump(referrers, f, ensure_ascii=False)

    # 战绩结算
    c_path = 'ghrs-data/clones_ledger.csv'
    total_clones = 0
    milestone_date = None
    if os.path.exists(c_path):
        c_df = pd.read_csv(c_path).sort_values('date')
        c_df['cum'] = c_df['clones'].cumsum()
        total_clones = int(c_df['clones'].sum())

        level = (total_clones // 5000) * 5000
        if level >= 5000:
            hit = c_df[c_df['cum'] >= level]
            if not hit.empty:
                milestone_date = str(hit['date'].iloc[0])

    stats = {
        'total_clones': total_clones,
        'stars': repo_info.get('stargazers_count', 0),
        'forks': repo_info.get('forks_count', 0),
        'milestone_date': milestone_date,
    }
    with open('bunker-stats.json', 'w', encoding='utf-8') as f:
        json.dump(stats, f, ensure_ascii=False)
    print(f'✅ Ledger synced. Total Clones: {total_clones}')
