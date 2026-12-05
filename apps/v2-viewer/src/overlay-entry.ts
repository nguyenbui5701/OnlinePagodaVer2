import { gatewayUrl, postGateway, readSettings } from './live-api.ts';
import { overlayContext } from './overlay-context.ts';
import { overlayQuery } from './live-settings.ts';

// OBS's permission-level callback requires no configured control permissions.
async function obsCaptureAvailable() {
  const obs = (window as Window & {obsstudio?: {getControlLevel?: (receive:(level:number)=>void)=>void}}).obsstudio;
  if (!obs?.getControlLevel) return false;
  return new Promise<boolean>(resolve=>{
    const expires = setTimeout(()=>resolve(false),650);
    const finish = (supported:boolean) => { clearTimeout(expires); resolve(supported); };
    try { obs.getControlLevel!(level=>finish(Number.isInteger(level) && level>=0 && level<=5)); }
    catch { finish(false); }
  });
}

async function startOverlay() {
  try {
    const requested = new URLSearchParams(location.search).get('role');
    const role = requested === 'mirror' ? 'mirror' : requested === 'primary' || await obsCaptureAvailable() ? 'capture' : 'auto';
    const snapshot = readSettings(await (await postGateway('/overlay-settings')).json());
    overlayContext.settings = { query: overlayQuery(snapshot.settings), revision: snapshot.revision, role };
  } catch {
    document.querySelector('#status')!.textContent = 'Đang chờ Gateway cục bộ ở ' + gatewayUrl + '.';
    setTimeout(() => void startOverlay(),2000);
    return;
  }
  await import('./main.ts');
}

void startOverlay().catch(() => {
  document.querySelector('#status')!.textContent = 'Không khởi tạo được Overlay. Tải lại trang để thử lại.';
});
