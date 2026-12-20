'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X, Tag, Plus, Trash2, Power, Sparkles } from 'lucide-react';
import type { VoucherDto } from '@/lib/types/domain';

interface VoucherManagementModalProps {
  onUpdated: () => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

export const VoucherManagementModal: React.FC<VoucherManagementModalProps> = ({
  onUpdated,
  onShowToast,
  onClose,
}) => {
  const [vouchers, setVouchers] = useState<VoucherDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [discountAmount, setDiscountAmount] = useState('15000');
  const [minSpend, setMinSpend] = useState('50000');
  const [description, setDescription] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const loadVouchers = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/vouchers', { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as { vouchers?: VoucherDto[] };
        setVouchers(json.vouchers ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/vouchers', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { vouchers: [] }))
      .then((json: { vouchers?: VoucherDto[] }) => {
        if (active) setVouchers(json.vouchers ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) {
      onShowToast('Kode voucher tidak boleh kosong.');
      return;
    }

    const discountNum = parseInt(discountAmount.replace(/\D/g, ''), 10) || 10000;
    const minSpendNum = parseInt(minSpend.replace(/\D/g, ''), 10) || 50000;

    const res = await fetch('/api/admin/vouchers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: code.trim().toUpperCase(),
        discountType: 'nominal',
        discountAmount: discountNum,
        minSpend: minSpendNum,
        description:
          description.trim() ||
          `Potongan Rp ${discountNum.toLocaleString('id-ID')}`,
        isActive: true,
      }),
    });
    if (!res.ok) {
      const err = (await res.json()) as { error?: string };
      onShowToast(err.error || 'Gagal membuat voucher.');
      return;
    }

    onShowToast(`Voucher ${code.trim().toUpperCase()} berhasil dibuat.`);
    setCode('');
    setDescription('');
    setShowAddForm(false);
    await loadVouchers();
    onUpdated();
  };

  const handleToggle = async (targetCode: string) => {
    const res = await fetch(
      `/api/admin/vouchers/${encodeURIComponent(targetCode)}`,
      { method: 'PATCH' },
    );
    if (res.ok) {
      onShowToast(`Status voucher ${targetCode} diperbarui.`);
      await loadVouchers();
      onUpdated();
    }
  };

  const handleDelete = async (targetCode: string) => {
    const res = await fetch(
      `/api/admin/vouchers/${encodeURIComponent(targetCode)}`,
      { method: 'DELETE' },
    );
    if (res.ok) {
      onShowToast(`Voucher ${targetCode} dihapus.`);
      await loadVouchers();
      onUpdated();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 backdrop-blur-xs animate-in fade-in select-none"
      onClick={onClose}
    >
      <div
        className="depth-card rim-light bg-white rounded-[28px] max-w-[480px] w-full p-4 shadow-2xl border border-[#ECE4DA] max-h-[92vh] overflow-y-auto no-scrollbar relative animate-in zoom-in-95 font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3.5 border-b border-[#ECE4DA]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#26160F] text-[#FDB882] flex items-center justify-center shadow-xs shrink-0 border border-[#382015]">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif text-[19px] font-bold text-[#26160F]">
                Kelola Promo &amp; Voucher
              </h3>
              <p className="text-[11px] text-[#75645C]">
                Atur kupon diskon server-side untuk pelanggan Patawi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-[#FAF7F2] hover:bg-[#EFE8E0] text-[#75645C] hover:text-[#26160F] flex items-center justify-center transition-colors cursor-pointer border border-[#ECE4DA]"
            aria-label="Tutup Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#26160F]">
            Daftar Kupon ({vouchers.length})
          </span>
          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="min-h-[44px] flex items-center gap-1.5 bg-[#26160F] hover:bg-[#C86826] text-white px-4 py-2 rounded-full text-xs font-bold shadow-xs transition-all cursor-pointer active:scale-95 border border-[#382015]"
          >
            <Plus className="w-3.5 h-3.5 text-[#FDB882]" />
            {showAddForm ? 'Batal Tambah' : 'Tambah Voucher'}
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleCreateVoucher}
            className="mt-3.5 p-4 bg-[#FAF7F2] rounded-[12px] border border-[#ECE4DA] space-y-3 text-xs animate-in fade-in"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#865225]">
              <Sparkles className="w-3.5 h-3.5 text-[#C86826]" />
              <span>Buat Kupon Diskon Baru</span>
            </div>

            <div>
              <label className="text-[10.5px] font-bold text-[#75645C] block mb-1">
                Kode Kupon (Uppercase) *
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="CONTOH: PATAWIFRESH"
                required
                className="w-full bg-white border border-[#ECE4DA] rounded-[12px] px-3.5 py-2 font-mono text-xs font-bold text-[#26160F] min-h-[44px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="text-[10.5px] font-bold text-[#75645C] block mb-1">
                  Potongan Diskon (Rp) *
                </label>
                <input
                  type="number"
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(e.target.value)}
                  required
                  className="w-full bg-white border border-[#ECE4DA] rounded-[12px] px-3 py-2 font-bold text-xs text-[#26160F] min-h-[44px]"
                />
              </div>
              <div>
                <label className="text-[10.5px] font-bold text-[#75645C] block mb-1">
                  Minimal Belanja (Rp) *
                </label>
                <input
                  type="number"
                  value={minSpend}
                  onChange={(e) => setMinSpend(e.target.value)}
                  required
                  className="w-full bg-white border border-[#ECE4DA] rounded-[12px] px-3 py-2 font-bold text-xs text-[#26160F] min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label className="text-[10.5px] font-bold text-[#75645C] block mb-1">
                Keterangan Promo
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Diskon spesial roastery Purwokerto Utara"
                className="w-full bg-white border border-[#ECE4DA] rounded-[12px] px-3.5 py-2 text-xs text-[#26160F] min-h-[44px]"
              />
            </div>

            <button
              type="submit"
              className="min-h-[44px] w-full bg-[#C86826] hover:bg-[#D47A33] text-white py-2.5 px-4 rounded-full font-bold text-xs shadow-xs transition-all cursor-pointer active:scale-95 border border-[#E08A44]/40"
            >
              Simpan &amp; Aktifkan Voucher
            </button>
          </form>
        )}

        <div className="mt-3.5 space-y-3">
          {loading ? (
            <p className="text-xs text-[#75645C]">Memuat daftar voucher...</p>
          ) : (
            vouchers.map((v) => (
              <div
                key={v.code}
                className={`p-3.5 rounded-[12px] border transition-all ${
                  v.isActive
                    ? 'depth-card rim-light bg-white border-[#ECE4DA]'
                    : 'bg-[#FAF7F2] border-dashed border-[#D9CEC5] opacity-65'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-xs bg-[#FAF7F2] text-[#26160F] px-2.5 py-1 rounded border border-[#ECE4DA]">
                        {v.code}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          v.isActive
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-[#ECE4DA] text-[#75645C]'
                        }`}
                      >
                        {v.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                      <span className="text-[10px] text-[#75645C]">
                        Dipakai {v.usedCount}x
                      </span>
                    </div>

                    <h5 className="font-serif text-[15px] font-bold text-[#C86826] mt-1.5">
                      Potongan Rp {v.discountAmount.toLocaleString('id-ID')}
                    </h5>
                    <p className="text-[11px] text-[#75645C] mt-0.5">
                      Min. Belanja: Rp {v.minSpend.toLocaleString('id-ID')}
                    </p>
                    {v.description && (
                      <span className="text-[10.5px] text-[#865225] italic block mt-0.5">
                        {v.description}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggle(v.code)}
                      className="w-9 h-9 rounded-xl bg-[#FAF7F2] hover:bg-[#EFE8E0] border border-[#ECE4DA] flex items-center justify-center text-[#5C4D46] cursor-pointer"
                      title={v.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(v.code)}
                      className="w-9 h-9 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 flex items-center justify-center text-red-600 cursor-pointer"
                      title="Hapus Voucher"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
