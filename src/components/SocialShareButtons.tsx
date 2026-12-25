import { Check, Copy, Facebook, Linkedin, Share2 } from 'lucide-react';
import { useState } from 'react';
import { logEngagementEvent } from '../services/portalService';

interface SocialShareButtonsProps {
  title: string;
  targetId: string;
  municipality?: string;
  compact?: boolean;
}

export function SocialShareButtons({
  title,
  targetId,
  municipality,
  compact = false,
}: SocialShareButtonsProps) {
  const [copied, setCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?pauta=${encodeURIComponent(targetId)}`
      : '';

  const handleShare = (channel: 'whatsapp' | 'x' | 'facebook' | 'linkedin' | 'copy') => {
    void logEngagementEvent({
      eventType: 'social_share',
      targetId,
      channel,
      municipality,
    });

    const encodedUrl = encodeURIComponent(shareUrl);
    const encodedText = encodeURIComponent(`${title} — Portal Walter Luiz Heck · Crissiumal RS`);

    if (channel === 'copy') {
      if (navigator.clipboard) {
        void navigator.clipboard.writeText(`${title} ${shareUrl}`);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
      return;
    }

    const targets: Record<string, string> = {
      whatsapp: `https://api.whatsapp.com/send?text=${encodedText}%20${encodedUrl}`,
      x: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    };

    const targetHref = targets[channel];
    if (targetHref) {
      const link = document.createElement('a');
      link.href = targetHref;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.click();
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!compact && (
        <span className="text-xs text-[#436157] font-medium mr-1">Compartilhar pauta:</span>
      )}
      <button
        type="button"
        onClick={() => handleShare('whatsapp')}
        aria-label="Compartilhar no WhatsApp"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[#CBE2DE] bg-white text-[#10241D] hover:border-[#15803D] hover:text-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Share2 className="w-3.5 h-3.5" />
        WhatsApp
      </button>
      <button
        type="button"
        onClick={() => handleShare('x')}
        aria-label="Compartilhar no X"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[#CBE2DE] bg-white text-[#10241D] hover:border-[#0284C7] hover:text-[#0284C7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        X / Twitter
      </button>
      <button
        type="button"
        onClick={() => handleShare('facebook')}
        aria-label="Compartilhar no Facebook"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[#CBE2DE] bg-white text-[#10241D] hover:border-[#0284C7] hover:text-[#0284C7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Facebook className="w-3.5 h-3.5" />
        Facebook
      </button>
      {!compact && (
        <button
          type="button"
          onClick={() => handleShare('linkedin')}
          aria-label="Compartilhar no LinkedIn"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[#CBE2DE] bg-white text-[#10241D] hover:border-[#0284C7] hover:text-[#0284C7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Linkedin className="w-3.5 h-3.5" />
          LinkedIn
        </button>
      )}
      <button
        type="button"
        onClick={() => handleShare('copy')}
        aria-label="Copiar link da publicação"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-[#CBE2DE] bg-[#ECF6F4] text-[#10241D] hover:border-[#15803D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
        {copied ? 'Link copiado' : 'Copiar link'}
      </button>
    </div>
  );
}
