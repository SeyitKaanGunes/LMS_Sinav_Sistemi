'use client';

import { useState, useRef, useCallback } from 'react';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = 'İçerik yazın...',
  className = '',
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  const execCommand = useCallback((command: string, value?: string) => {
    document.execCommand(command, false, value);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  }, [onChange]);

  const handleInput = useCallback(() => {
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  }, [onChange]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // Handle Tab key for indentation
    if (e.key === 'Tab') {
      e.preventDefault();
      execCommand('insertHTML', '&nbsp;&nbsp;&nbsp;&nbsp;');
    }
  };

  const insertLink = () => {
    const url = prompt('Link URL girin:');
    if (url) {
      execCommand('createLink', url);
    }
  };

  const insertImage = () => {
    const url = prompt('Resim URL girin:');
    if (url) {
      execCommand('insertImage', url);
    }
  };

  return (
    <div className={`border dark:border-gray-700 rounded-lg overflow-hidden ${className}`}>
      {/* Toolbar */}
      <div className="flex flex-wrap gap-1 p-2 bg-gray-50 dark:bg-gray-800 border-b dark:border-gray-700">
        {/* Text formatting */}
        <button
          type="button"
          onClick={() => execCommand('bold')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded font-bold"
          title="Kalın"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => execCommand('italic')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded italic"
          title="İtalik"
        >
          I
        </button>
        <button
          type="button"
          onClick={() => execCommand('underline')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded underline"
          title="Altı çizili"
        >
          U
        </button>
        <button
          type="button"
          onClick={() => execCommand('strikeThrough')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded line-through"
          title="Üstü çizili"
        >
          S
        </button>

        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />

        {/* Headers */}
        <button
          type="button"
          onClick={() => execCommand('formatBlock', 'h1')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm font-bold"
          title="Başlık 1"
        >
          H1
        </button>
        <button
          type="button"
          onClick={() => execCommand('formatBlock', 'h2')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm font-bold"
          title="Başlık 2"
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => execCommand('formatBlock', 'h3')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm font-bold"
          title="Başlık 3"
        >
          H3
        </button>
        <button
          type="button"
          onClick={() => execCommand('formatBlock', 'p')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm"
          title="Paragraf"
        >
          P
        </button>

        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />

        {/* Lists */}
        <button
          type="button"
          onClick={() => execCommand('insertUnorderedList')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
          title="Madde listesi"
        >
          •
        </button>
        <button
          type="button"
          onClick={() => execCommand('insertOrderedList')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
          title="Numaralı liste"
        >
          1.
        </button>

        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />

        {/* Alignment */}
        <button
          type="button"
          onClick={() => execCommand('justifyLeft')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-xs"
          title="Sola hizala"
        >
          ⫷
        </button>
        <button
          type="button"
          onClick={() => execCommand('justifyCenter')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-xs"
          title="Ortala"
        >
          ⫸
        </button>
        <button
          type="button"
          onClick={() => execCommand('justifyRight')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-xs"
          title="Sağa hizala"
        >
          ⫸
        </button>

        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />

        {/* Links & Media */}
        <button
          type="button"
          onClick={insertLink}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm"
          title="Link ekle"
        >
          🔗
        </button>
        <button
          type="button"
          onClick={insertImage}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm"
          title="Resim ekle"
        >
          🖼️
        </button>

        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />

        {/* Code & Quote */}
        <button
          type="button"
          onClick={() => execCommand('formatBlock', 'pre')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm font-mono"
          title="Kod bloğu"
        >
          {'</>'}
        </button>
        <button
          type="button"
          onClick={() => execCommand('formatBlock', 'blockquote')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm"
          title="Alıntı"
        >
          "
        </button>

        <div className="w-px bg-gray-300 dark:bg-gray-600 mx-1" />

        {/* Undo/Redo */}
        <button
          type="button"
          onClick={() => execCommand('undo')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm"
          title="Geri al"
        >
          ↶
        </button>
        <button
          type="button"
          onClick={() => execCommand('redo')}
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded text-sm"
          title="İleri al"
        >
          ↷
        </button>
      </div>

      {/* Editor */}
      <div
        ref={editorRef}
        contentEditable
        onInput={handleInput}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={handleKeyDown}
        dangerouslySetInnerHTML={{ __html: value }}
        className={`
          min-h-[200px] p-4 outline-none
          bg-white dark:bg-gray-900
          text-gray-900 dark:text-white
          prose dark:prose-invert max-w-none
          [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mb-4
          [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mb-3
          [&_h3]:text-lg [&_h3]:font-bold [&_h3]:mb-2
          [&_p]:mb-2
          [&_ul]:list-disc [&_ul]:ml-4
          [&_ol]:list-decimal [&_ol]:ml-4
          [&_blockquote]:border-l-4 [&_blockquote]:border-gray-300 [&_blockquote]:pl-4 [&_blockquote]:italic
          [&_pre]:bg-gray-100 [&_pre]:dark:bg-gray-800 [&_pre]:p-2 [&_pre]:rounded [&_pre]:font-mono
          [&_a]:text-blue-600 [&_a]:underline
          [&_img]:max-w-full [&_img]:rounded
          ${!value && !isFocused ? 'text-gray-400' : ''}
        `}
        data-placeholder={placeholder}
        style={{
          minHeight: '200px',
        }}
      />

      {/* Placeholder */}
      {!value && !isFocused && (
        <div className="absolute top-[calc(2.5rem+1px)] left-4 text-gray-400 pointer-events-none">
          {placeholder}
        </div>
      )}
    </div>
  );
}
