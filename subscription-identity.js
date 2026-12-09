// Deterministic local identification. Not AI inference and not proof of a billing relationship.
const brands=[['Crunchyroll','crunchyroll.com'],['Netflix','netflix.com'],['Spotify','spotify.com'],['Disney+','disneyplus.com'],['Hulu','hulu.com'],['YouTube Premium','youtube.com'],['ChatGPT','openai.com'],['Microsoft 365','microsoft.com']];
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
const safe=x=>String(x??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,180);
const escapeRE=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function senderDomain(from){const m=String(from??'').match(/@([a-z0-9.-]+)(?=>|\s|$)/i);return m?m[1].toLowerCase():''}
const domainIs=(actual,expected)=>actual===expected||actual.endsWith('.'+expected);
const isShared=d=>['google.com','apple.com','paypal.com','stripe.com','paddle.com','amazon.com'].some(x=>domainIs(d,x));
export function identifySubscription({subject='',from='',body='',billingCompany='',product=''},records=[]){
 const domain=senderDomain(from),billing=safe(billingCompany),p=safe(product),text=safe(subject),flat=String(body??'').replace(/\s+/g,' ').slice(0,60000);
 const found=[];
 for(const [brand,brandDomain] of brands){const b=escapeRE(brand),token=new RegExp('(?:^|[^\\p{L}\\p{N}])'+b+'(?=$|[^\\p{L}\\p{N}])','iu');const context=new RegExp('(?:your|the|for|to|plan:|product:|service:)\\s+'+b+'(?:\\s+(?:premium|mega fan|fan|standard|basic|plus))?\\s*(?:subscription|membership|plan|trial|renewal|account)|'+b+'\\s+(?:subscription|membership|plan|trial|renewal)','iu');
 if(token.test(text)||token.test(p)||context.test(flat)||(domainIs(domain,brandDomain)&&token.test(flat)))found.push(brand);
 }
 if(found.length===1)return {company:found[0],billingCompany:billing,sourceDomain:domain,identityStatus:'recognizable service in email'};
 if(found.length>1)return {company:p||billing,billingCompany:billing,sourceDomain:domain,identityStatus:'multiple services · verify'};
 const previous=!domain||isShared(domain)?[]:records.filter(s=>s.identityConfirmed===true&&s.sourceDomain===domain&&norm(s.billingCompany)===norm(billing)&&norm(s.company)!==norm(billing));
 const aliases=[...new Set(previous.map(s=>s.company))];
 if(aliases.length===1)return {company:aliases[0],billingCompany:billing,sourceDomain:domain,identityStatus:'previously confirmed billing identity'};
 if(p)return {company:p,billingCompany:billing,sourceDomain:domain,identityStatus:'receipt product label · verify'};
 return {company:billing,billingCompany:billing,sourceDomain:domain,identityStatus:'service name uncertain · verify'};
}
