'use strict';
// Khi dgvc-config.json hỏng: KHÔNG tự khôi phục. Chỉ khi có bản .lkg hợp lệ mới hỏi người dùng, nêu rõ công ty / thư mục sẽ được dùng lại, và chỉ làm khi họ đồng ý.
// Tệp hỏng luôn được giữ lại. Sau khi khôi phục, giấy phép và đối chiếu công ty vẫn chạy như bình thường (sai công ty → bị từ chối ở bước đó).

const fmt = (d) => {
  const rows = d.companies.map((c) => `• ${c.name} (MST ${c.mst})${c.mst === d.activeMst ? ' — công ty đang mở' : ''}\n   ${c.dataFolder}${c.exists ? '' : '  [KHÔNG thấy dữ liệu ở đây]'}`);
  return `Bản dự phòng ghi lúc: ${d.savedAt ? new Date(d.savedAt).toLocaleString('vi-VN') : 'không rõ'}\n\nCông ty sẽ được dùng lại:\n${rows.join('\n') || '(không có)'}`;
};

/** @returns {'no-config-problem'|'restored'|'declined'|'unavailable'} */
function offerConfigRecovery(ctx, { dialog, log = () => {} }) {
  try { ctx.readConfig(); return 'no-config-problem'; } catch (e) { if (e.code !== 'VALIDATION_FAILED') throw e; }
  let desc;
  try { desc = ctx.describeLkgConfig(); } catch (e) { log('config-lkg', e.message); desc = null; }
  if (!desc) {
    dialog.showErrorBox('Cấu hình DGVC bị hỏng', 'Không có bản cấu hình dự phòng hợp lệ để khôi phục. Tệp cấu hình được giữ nguyên — liên hệ HAK để được hỗ trợ.');
    return 'unavailable';
  }
  const r = dialog.showMessageBoxSync({
    type: 'warning', buttons: ['Khôi phục từ bản dự phòng', 'Thoát'], defaultId: 1, cancelId: 1, noLink: true,
    title: 'Cấu hình DGVC bị hỏng', message: 'Tệp cấu hình bị hỏng. Có bản dự phòng hợp lệ — khôi phục?',
    detail: `${fmt(desc)}\n\nTệp hỏng được giữ lại để điều tra. Dữ liệu công ty không bị thay đổi; giấy phép vẫn được kiểm tra như thường lệ.`,
  });
  if (r !== 0) return 'declined';
  const out = ctx.restoreConfigFromLkg();
  log('config-lkg-restored', out.backup);
  return 'restored';
}

module.exports = { offerConfigRecovery };
