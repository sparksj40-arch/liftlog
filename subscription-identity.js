// Deterministic local identification. Not AI inference and not proof of a billing relationship.
const brands=[['C25K','c25kfree.com'],['Lovable','lovable.dev'],['Crunchyroll','crunchyroll.com'],['Netflix','netflix.com'],['Spotify','spotify.com'],['Disney+','disneyplus.com'],['Hulu','hulu.com'],['YouTube Premium','youtube.com'],['ChatGPT','openai.com'],['Microsoft 365','microsoft.com']];
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const safe=x=>String(x??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,180);
const escapeRE=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function senderDomain(from){const m=String(from??'').match(/@([a-z0-9.-]+)(?=>|\s|$)/i);return m?m[1].toLowerCase():''}
const domainIs=(actual,expected)=>actual===expected||actual.endsWith('.'+expected);
// Public listing icons only. Never use tracking links or receipt URLs as images.
const appIcons={
 'c25k':'https://play-lh.googleusercontent.com/LLzomBh_-4EYW7l4OYbAe97ira604LYk6t4xP3mlpXM6srQKLrKDz59shSNhTPZ08Wk2Jt7V9bgABqmHsY9Odgg=s48',
 'crunchyroll':'https://play-lh.googleusercontent.com/FUEOotGzxEZqItvGGov0YBiOhZBCACxCM6kF37OtpWrCG9H6EyxSeY2G8PDXQGueLxlxtL3Xr0fbkvXaQ67NLg=s48'
};
export function safeIconUrl(value){
 try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='play-lh.googleusercontent.com'&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/[A-Za-z0-9_=-]{8,500}$/.test(u.pathname)?u.href:''}catch{return ''}
}
export function displayIcon(record){
 const name=norm(record?.company),url=safeIconUrl(record?.iconUrl)||appIcons[name]||'';
 const website=record?.serviceKind==='website'||name==='lovable'||/\.[a-z]{2,6}$/.test(name);
 return {url,fallback:website?'.com':String(record?.company||'?').trim().slice(0,2).toUpperCase()};
}
export function receiptApp(product){
 // Google Play labels often end in (actual app title), rather than the developer or plan.
 const label=safe(product),m=label.match(/\(([^()]{2,120})\)\s*$/);
 if(!m)return '';
 return safe(m[1].split(':')[0]).replace(/[®™]/g,'').trim();
}
export function estimateRenewal(date,frequency){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return '';
 const d=new Date(date+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==date)return '';
 if(frequency==='weekly')d.setUTCDate(d.getUTCDate()+7);
 else {const months={monthly:1,quarterly:3,annual:12}[frequency];if(!months)return '';const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,end))}
 return d.toISOString().slice(0,10);
}
const isShared=d=>['google.com','apple.com','paypal.com','stripe.com','paddle.com','amazon.com'].some(x=>domainIs(d,x));
export function identifySubscription({subject='',from='',body='',billingCompany='',product=''},records=[]){
 const domain=senderDomain(from),billing=safe(billingCompany),p=safe(product),text=safe(subject),flat=String(body??'').replace(/\s+/g,' ').slice(0,60000);
 const found=[];
 for(const [brand,brandDomain] of brands){const b=escapeRE(brand),token=new RegExp('(?:^|[^\\p{L}\\p{N}])'+b+'(?=$|[^\\p{L}\\p{N}])','iu');const context=new RegExp('(?:your|the|for|to|plan:|product:|service:)\\s+'+b+'(?:\\s+(?:premium|mega fan|fan|standard|basic|plus))?\\s*(?:subscription|membership|plan|trial|renewal|account)|'+b+'\\s+(?:subscription|membership|plan|trial|renewal)','iu');
 if(token.test(text)||token.test(p)||context.test(flat)||(domainIs(domain,brandDomain)&&token.test(flat)))found.push(brand);
 }
 if(found.length===1)return {company:found[0],billingCompany:billing,sourceDomain:domain,identityStatus:'recognizable service in email',...(appIcons[norm(found[0])]?{iconUrl:appIcons[norm(found[0])],serviceKind:'app'}:found[0]==='Lovable'?{serviceKind:'website'}:{})};
 if(found.length>1)return {company:p||billing,billingCompany:billing,sourceDomain:domain,identityStatus:'multiple services · verify'};
 const previous=!domain||isShared(domain)?[]:records.filter(s=>s.identityConfirmed===true&&s.sourceDomain===domain&&norm(s.billingCompany)===norm(billing)&&norm(s.company)!==norm(billing));
 const aliases=[...new Set(previous.map(s=>s.company))];
 if(aliases.length===1)return {company:aliases[0],billingCompany:billing,sourceDomain:domain,identityStatus:'previously confirmed billing identity'};
 if(p){const app=domainIs(domain,'google.com')?receiptApp(p):'';return {company:app||p,billingCompany:billing,sourceDomain:domain,identityStatus:app?'app name in receipt item · verify':'receipt product label · verify',...(app?{serviceKind:'app'}:{})}}
 return {company:billing,billingCompany:billing,sourceDomain:domain,identityStatus:'service name uncertain · verify'};
}
