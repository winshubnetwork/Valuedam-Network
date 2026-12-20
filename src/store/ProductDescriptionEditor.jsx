import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Node } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Youtube from '@tiptap/extension-youtube';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';

import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Captions,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline,
  Undo2,
  Video,
} from 'lucide-react';

import { descriptionToEditorHtml } from './productDescription';

const DEFAULT_TEXT_COLOR = '#111827';
const DEFAULT_HIGHLIGHT_COLOR = '#fff2a8';

const TEXT_COLORS = [
  '#111827',
  '#374151',
  '#6b7280',
  '#dc2626',
  '#ea580c',
  '#d97706',
  '#16a34a',
  '#0891b2',
  '#2563eb',
  '#7c3aed',
  '#db2777',
  '#ffffff',
];

const HIGHLIGHT_COLORS = [
  '#fff2a8',
  '#fde68a',
  '#fecaca',
  '#fed7aa',
  '#bbf7d0',
  '#bae6fd',
  '#c7d2fe',
  '#e9d5ff',
  '#fbcfe8',
  '#e5e7eb',
];

function normalizeHttpUrl(value) {
  const input = String(value || '').trim();

  if (!input) return null;

  try {
    const candidate = /^https?:\/\//i.test(input)
      ? input
      : `https://${input}`;

    const url = new URL(candidate);

    if (!['http:', 'https:'].includes(url.protocol)) {
      return null;
    }

    return url.href;
  } catch {
    return null;
  }
}

function getVideoInfo(value) {
  const normalized = normalizeHttpUrl(value);

  if (!normalized) return null;

  try {
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase().replace(/^www\./, '');

    const youtubeHosts = [
      'youtube.com',
      'm.youtube.com',
      'youtube-nocookie.com',
      'youtu.be',
    ];

    if (youtubeHosts.includes(host)) {
      let videoId = '';

      if (host === 'youtu.be') {
        videoId = url.pathname.split('/').filter(Boolean)[0] || '';
      } else {
        videoId =
          url.searchParams.get('v') ||
          url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] ||
          '';
      }

      if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return null;
      }

      return {
        type: 'youtube',
        src: `https://www.youtube.com/watch?v=${videoId}`,
      };
    }

    if (
      host === 'vimeo.com' ||
      host === 'player.vimeo.com'
    ) {
      const videoId =
        url.pathname.match(/\/(?:video\/)?(\d+)/)?.[1] || '';

      if (!/^\d+$/.test(videoId)) {
        return null;
      }

      return {
        type: 'vimeo',
        src: `https://player.vimeo.com/video/${videoId}`,
      };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Image extension with adjustable width and optional visible caption.
 * Images are still stored as ordinary HTML image content.
 */
const ResizableImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),

      width: {
        default: null,

        parseHTML: element => {
          const value =
            element.getAttribute('width') ||
            element.style.width ||
            '';

          const parsed = Number.parseInt(value, 10);

          return Number.isFinite(parsed) ? String(parsed) : null;
        },

        renderHTML: attributes => {
          if (!attributes.width) return {};

          const width = Math.min(
            2000,
            Math.max(50, Number.parseInt(attributes.width, 10) || 600)
          );

          return {
            width,
            style: `width: ${width}px; max-width: 100%; height: auto;`,
          };
        },
      },

      caption: {
        default: null,

        parseHTML: element => {
          const figure = element.closest('figure');
          return figure?.querySelector('figcaption')?.textContent || null;
        },
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure.product-description-image',

        getAttrs: element => {
          const img = element.querySelector('img');

          if (!img) return false;

          return {
            src: img.getAttribute('src'),
            alt: img.getAttribute('alt'),
            title: img.getAttribute('title'),
            width: img.getAttribute('width'),
            caption:
              element.querySelector('figcaption')?.textContent || null,
          };
        },
      },
      {
        tag: 'img[src]',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const {
      caption,
      ...imageAttributes
    } = HTMLAttributes;

    const image = [
      'img',
      {
        ...imageAttributes,
        loading: 'lazy',
        decoding: 'async',
      },
    ];

    if (caption) {
      return [
        'figure',
        { class: 'product-description-image' },
        image,
        ['figcaption', {}, caption],
      ];
    }

    return [
      'figure',
      { class: 'product-description-image' },
      image,
    ];
  },
});

/**
 * Vimeo video node.
 * YouTube uses the official Tiptap YouTube extension.
 */
const VimeoVideo = Node.create({
  name: 'vimeoVideo',

  group: 'block',

  atom: true,

  draggable: true,

  addAttributes() {
    return {
      src: {
        default: null,
      },

      title: {
        default: 'Vimeo video',
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-vimeo-video]',

        getAttrs: element => {
          const iframe = element.querySelector('iframe');

          if (!iframe) return false;

          return {
            src: iframe.getAttribute('src'),
            title: iframe.getAttribute('title') || 'Vimeo video',
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      {
        'data-vimeo-video': 'true',
        class: 'product-description-video',
        style: 'width: 100%; max-width: 100%; aspect-ratio: 16 / 9;',
      },
      [
        'iframe',
        {
          src: HTMLAttributes.src,
          title: HTMLAttributes.title || 'Vimeo video',
          width: '640',
          height: '360',
          frameborder: '0',
          allow: 'autoplay; fullscreen; picture-in-picture',
          allowfullscreen: 'true',
          loading: 'lazy',
          referrerpolicy: 'strict-origin-when-cross-origin',
        },
      ],
    ];
  },
});

const editorExtensions = [
  StarterKit.configure({
    heading: {
      levels: [2, 3, 4],
    },

    link: {
      openOnClick: false,
      autolink: true,
    },
  }),

  ResizableImage.configure({
    inline: false,
    allowBase64: false,
  }),

  Youtube.configure({
    controls: true,
    width: 640,
    height: 360,
  }),

  VimeoVideo,

  TextStyle,

  Color.configure({
    types: ['textStyle'],
  }),

  Highlight.configure({
    multicolor: true,
  }),

  TextAlign.configure({
    types: ['heading', 'paragraph'],
  }),
];

function ToolbarButton({
  icon: Icon,
  title,
  onClick,
  active = false,
  disabled = false,
}) {
  return (
    <button
      type="button"
      className={`pde-tool-button ${active ? 'is-active' : ''}`}
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={event => event.preventDefault()}
      onClick={onClick}
    >
      <Icon size={17} strokeWidth={2} />
    </button>
  );
}

function ToolbarDivider() {
  return <span className="pde-toolbar-divider" aria-hidden="true" />;
}

export default function ProductDescriptionEditor({
  value = '',
  onChange,
  disabled = false,
}) {
  const onChangeRef = useRef(onChange);

  const [textColor, setTextColor] = useState(DEFAULT_TEXT_COLOR);
  const [highlightColor, setHighlightColor] = useState(
    DEFAULT_HIGHLIGHT_COLOR
  );

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const initialContent = useMemo(
    () => descriptionToEditorHtml(value) || '<p></p>',
    // Initial editor content is synchronized separately below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const editor = useEditor({
    extensions: editorExtensions,

    content: initialContent,

    editable: !disabled,

    shouldRerenderOnTransaction: true,

    onUpdate: ({ editor: currentEditor }) => {
      onChangeRef.current?.(currentEditor.getHTML());
    },
  });

  // Keep external form changes synchronized without resetting the cursor
  // during normal editing.
  useEffect(() => {
    if (!editor) return;

    const nextContent =
      descriptionToEditorHtml(value) || '<p></p>';

    if (editor.getHTML() !== nextContent) {
      editor.commands.setContent(nextContent, {
        emitUpdate: false,
      });
    }
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(!disabled);
  }, [editor, disabled]);

  if (!editor) {
    return (
      <div className="pde-loading">
        Loading description editor...
      </div>
    );
  }

  const insertLink = () => {
    const currentUrl = editor.getAttributes('link').href || '';

    const entered = window.prompt(
      'Enter the website URL:',
      currentUrl
    );

    if (entered === null) return;

    const url = normalizeHttpUrl(entered);

    if (!url) {
      window.alert('Please enter a valid HTTP or HTTPS URL.');
      return;
    }

    editor
      .chain()
      .focus()
      .extendMarkRange('link')
      .setLink({
        href: url,
        target: '_blank',
        rel: 'noopener noreferrer',
      })
      .run();
  };

  const removeLink = () => {
    editor.chain().focus().unsetLink().run();
  };

  const insertImage = () => {
    const entered = window.prompt(
      'Enter the image URL (HTTPS recommended):'
    );

    if (!entered) return;

    const src = normalizeHttpUrl(entered);

    if (!src) {
      window.alert('Please enter a valid HTTP or HTTPS image URL.');
      return;
    }

    const alt = window.prompt(
      'Enter a short description of the image (alt text):',
      ''
    );

    const caption = window.prompt(
      'Enter an image caption (optional):',
      ''
    );

    editor
      .chain()
      .focus()
      .setImage({
        src,
        alt: alt || '',
        title: alt || '',
        width: 600,
        caption: caption?.trim() || null,
      })
      .run();
  };

  const insertVideo = () => {
    const entered = window.prompt(
      'Paste a YouTube or Vimeo video URL:'
    );

    if (!entered) return;

    const video = getVideoInfo(entered);

    if (!video) {
      window.alert(
        'Please enter a valid YouTube or Vimeo video URL.'
      );
      return;
    }

    if (video.type === 'youtube') {
      editor
        .chain()
        .focus()
        .setYoutubeVideo({
          src: video.src,
          width: 640,
          height: 360,
        })
        .run();

      return;
    }

    editor
      .chain()
      .focus()
      .insertContent({
        type: 'vimeoVideo',
        attrs: {
          src: video.src,
          title: 'Vimeo video',
        },
      })
      .run();
  };

  const changeImageWidth = amount => {
    if (!editor.isActive('image')) {
      window.alert('Select an image first.');
      return;
    }

    const currentWidth =
      Number.parseInt(editor.getAttributes('image').width, 10) || 600;

    const nextWidth = Math.min(
      2000,
      Math.max(50, currentWidth + amount)
    );

    editor
      .chain()
      .focus()
      .updateAttributes('image', {
        width: nextWidth,
      })
      .run();
  };

  const editImageCaption = () => {
    if (!editor.isActive('image')) {
      window.alert('Select an image first.');
      return;
    }

    const currentCaption =
      editor.getAttributes('image').caption || '';

    const caption = window.prompt(
      'Enter the image caption:',
      currentCaption
    );

    if (caption === null) return;

    editor
      .chain()
      .focus()
      .updateAttributes('image', {
        caption: caption.trim() || null,
      })
      .run();
  };

  const setHeading = level => {
    if (level === 'paragraph') {
      editor.chain().focus().setParagraph().run();
    } else {
      editor
        .chain()
        .focus()
        .setHeading({ level: Number(level) })
        .run();
    }
  };

  const applyTextColor = color => {
    setTextColor(color);
    editor.chain().focus().setColor(color).run();
  };

  const applyHighlight = color => {
    setHighlightColor(color);
    editor
      .chain()
      .focus()
      .toggleHighlight({ color })
      .run();
  };

  const clearFormatting = () => {
    editor
      .chain()
      .focus()
      .unsetAllMarks()
      .clearNodes()
      .run();
  };

  return (
    <div className={`pde-root ${disabled ? 'is-disabled' : ''}`}>
      <div className="pde-toolbar">
        <div className="pde-toolbar-group">
          <select
            className="pde-select"
            aria-label="Text style"
            value={
              editor.isActive('heading', { level: 2 })
                ? '2'
                : editor.isActive('heading', { level: 3 })
                  ? '3'
                  : editor.isActive('heading', { level: 4 })
                    ? '4'
                    : 'paragraph'
            }
            disabled={disabled}
            onChange={event => setHeading(event.target.value)}
          >
            <option value="paragraph">Paragraph</option>
            <option value="2">Heading 2</option>
            <option value="3">Heading 3</option>
            <option value="4">Heading 4</option>
          </select>
        </div>

        <ToolbarDivider />

        <div className="pde-toolbar-group">
          <ToolbarButton
            icon={Bold}
            title="Bold"
            active={editor.isActive('bold')}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleBold().run()}
          />

          <ToolbarButton
            icon={Italic}
            title="Italic"
            active={editor.isActive('italic')}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          />

          <ToolbarButton
            icon={Underline}
            title="Underline"
            active={editor.isActive('underline')}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          />

          <ToolbarButton
            icon={Strikethrough}
            title="Strikethrough"
            active={editor.isActive('strike')}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          />
        </div>

        <ToolbarDivider />

        <div className="pde-toolbar-group">
          <ToolbarButton
            icon={List}
            title="Bulleted list"
            active={editor.isActive('bulletList')}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          />

          <ToolbarButton
            icon={ListOrdered}
            title="Numbered list"
            active={editor.isActive('orderedList')}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          />

          <ToolbarButton
            icon={Quote}
            title="Blockquote"
            active={editor.isActive('blockquote')}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          />
        </div>

        <ToolbarDivider />

        <div className="pde-toolbar-group">
          <ToolbarButton
            icon={AlignLeft}
            title="Align left"
            active={editor.isActive({ textAlign: 'left' })}
            disabled={disabled}
            onClick={() => editor.chain().focus().setTextAlign('left').run()}
          />

          <ToolbarButton
            icon={AlignCenter}
            title="Align center"
            active={editor.isActive({ textAlign: 'center' })}
            disabled={disabled}
            onClick={() => editor.chain().focus().setTextAlign('center').run()}
          />

          <ToolbarButton
            icon={AlignRight}
            title="Align right"
            active={editor.isActive({ textAlign: 'right' })}
            disabled={disabled}
            onClick={() => editor.chain().focus().setTextAlign('right').run()}
          />

          <ToolbarButton
            icon={AlignJustify}
            title="Justify"
            active={editor.isActive({ textAlign: 'justify' })}
            disabled={disabled}
            onClick={() => editor.chain().focus().setTextAlign('justify').run()}
          />
        </div>

        <ToolbarDivider />

        <div className="pde-toolbar-group pde-color-group">
          <label className="pde-color-control" title="Text colour">
            <span className="pde-color-label">Text</span>
            <input
              type="color"
              value={textColor}
              disabled={disabled}
              onChange={event => applyTextColor(event.target.value)}
            />
          </label>

          <label className="pde-color-control" title="Highlight colour">
            <span className="pde-color-label">Highlight</span>
            <input
              type="color"
              value={highlightColor}
              disabled={disabled}
              onChange={event => applyHighlight(event.target.value)}
            />
          </label>

          <div className="pde-palette">
            <span className="pde-palette-label">Text palette</span>
            {TEXT_COLORS.map(color => (
              <button
                key={color}
                type="button"
                title={`Text colour ${color}`}
                className="pde-swatch"
                style={{ backgroundColor: color }}
                disabled={disabled}
                onMouseDown={event => event.preventDefault()}
                onClick={() => applyTextColor(color)}
              />
            ))}
          </div>

          <div className="pde-palette">
            <span className="pde-palette-label">Highlight palette</span>
            {HIGHLIGHT_COLORS.map(color => (
              <button
                key={color}
                type="button"
                title={`Highlight ${color}`}
                className="pde-swatch"
                style={{ backgroundColor: color }}
                disabled={disabled}
                onMouseDown={event => event.preventDefault()}
                onClick={() => applyHighlight(color)}
              />
            ))}
          </div>
        </div>

        <ToolbarDivider />

        <div className="pde-toolbar-group">
          <ToolbarButton
            icon={Link2}
            title="Insert or edit link"
            disabled={disabled}
            onClick={insertLink}
          />

          <ToolbarButton
            icon={Link2}
            title="Remove link"
            disabled={disabled || !editor.isActive('link')}
            onClick={removeLink}
          />

          <ToolbarButton
            icon={ImagePlus}
            title="Insert image"
            disabled={disabled}
            onClick={insertImage}
          />

          <ToolbarButton
            icon={Captions}
            title="Edit selected image caption"
            disabled={disabled || !editor.isActive('image')}
            onClick={editImageCaption}
          />

          <ToolbarButton
            icon={Minus}
            title="Make selected image smaller"
            disabled={disabled || !editor.isActive('image')}
            onClick={() => changeImageWidth(-100)}
          />

          <ToolbarButton
            icon={Plus}
            title="Make selected image larger"
            disabled={disabled || !editor.isActive('image')}
            onClick={() => changeImageWidth(100)}
          />

          <ToolbarButton
            icon={Video}
            title="Insert YouTube or Vimeo video"
            disabled={disabled}
            onClick={insertVideo}
          />
        </div>

        <ToolbarDivider />

        <div className="pde-toolbar-group">
          <ToolbarButton
            icon={Undo2}
            title="Undo"
            disabled={disabled || !editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
          />

          <ToolbarButton
            icon={Redo2}
            title="Redo"
            disabled={disabled || !editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
          />

          <ToolbarButton
            icon={RemoveFormatting}
            title="Clear formatting"
            disabled={disabled}
            onClick={clearFormatting}
          />
        </div>
      </div>

      <div className="pde-editor-area">
        <EditorContent editor={editor} />
      </div>

      <div className="pde-footer">
        <span>
          Format your description, add images, captions and videos.
        </span>
        <span>
          {disabled ? 'Editing disabled' : 'Changes are saved with the product'}
        </span>
      </div>

      <style>{`
        .pde-root {
          width: 100%;
          border: 1px solid #d1d5db;
          border-radius: 10px;
          overflow: hidden;
          background: #fff;
          color: #111827;
        }

        .pde-root.is-disabled {
          opacity: 0.7;
        }

        .pde-toolbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 6px;
          padding: 10px;
          background: #f9fafb;
          border-bottom: 1px solid #e5e7eb;
        }

        .pde-toolbar-group {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 4px;
        }

        .pde-toolbar-divider {
          display: block;
          width: 1px;
          height: 26px;
          margin: 0 3px;
          background: #d1d5db;
        }

        .pde-tool-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 34px;
          height: 34px;
          padding: 0;
          border: 1px solid transparent;
          border-radius: 6px;
          background: transparent;
          color: #374151;
          cursor: pointer;
        }

        .pde-tool-button:hover:not(:disabled) {
          background: #e5e7eb;
        }

        .pde-tool-button.is-active {
          color: #111827;
          background: #f5b82e;
          border-color: #e3a817;
        }

        .pde-tool-button:disabled {
          opacity: 0.35;
          cursor: not-allowed;
        }

        .pde-select {
          height: 34px;
          min-width: 125px;
          padding: 0 8px;
          border: 1px solid #d1d5db;
          border-radius: 6px;
          background: #fff;
          color: #111827;
        }

        .pde-color-control {
          display: inline-flex;
          align-items: center;
          gap: 5px;
          font-size: 11px;
          color: #4b5563;
        }

        .pde-color-control input {
          width: 27px;
          height: 27px;
          padding: 2px;
          border: 1px solid #d1d5db;
          border-radius: 5px;
          background: #fff;
          cursor: pointer;
        }

        .pde-palette {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 3px;
          padding-left: 4px;
        }

        .pde-palette-label {
          width: 100%;
          font-size: 10px;
          color: #6b7280;
        }

        .pde-swatch {
          width: 15px;
          height: 15px;
          padding: 0;
          border: 1px solid #9ca3af;
          border-radius: 50%;
          cursor: pointer;
        }

        .pde-swatch:disabled {
          cursor: not-allowed;
          opacity: 0.4;
        }

        .pde-editor-area {
          min-height: 260px;
          padding: 16px;
          background: #fff;
        }

        .pde-editor-area .tiptap {
          min-height: 225px;
          outline: none;
          line-height: 1.7;
          font-size: 15px;
          color: #111827;
          overflow-wrap: anywhere;
        }

        .pde-editor-area .tiptap > * + * {
          margin-top: 0.75em;
        }

        .pde-editor-area .tiptap h2 {
          font-size: 1.5em;
          font-weight: 700;
        }

        .pde-editor-area .tiptap h3 {
          font-size: 1.25em;
          font-weight: 700;
        }

        .pde-editor-area .tiptap h4 {
          font-size: 1.1em;
          font-weight: 700;
        }

        .pde-editor-area .tiptap ul,
        .pde-editor-area .tiptap ol {
          padding-left: 25px;
        }

        .pde-editor-area .tiptap blockquote {
          padding-left: 14px;
          border-left: 4px solid #f5b82e;
          color: #4b5563;
        }

        .pde-editor-area .tiptap a {
          color: #2563eb;
          text-decoration: underline;
        }

        .pde-editor-area .tiptap figure.product-description-image {
          display: block;
          max-width: 100%;
          margin: 16px auto;
          text-align: center;
        }

        .pde-editor-area .tiptap figure img {
          display: block;
          max-width: 100%;
          height: auto;
          margin: 0 auto;
          border-radius: 6px;
        }

        .pde-editor-area .tiptap figcaption {
          margin-top: 6px;
          color: #6b7280;
          font-size: 13px;
          font-style: italic;
          text-align: center;
        }

        .pde-editor-area .tiptap iframe {
          display: block;
          width: 100%;
          max-width: 100%;
          aspect-ratio: 16 / 9;
          border: 0;
        }

        .pde-editor-area .tiptap .ProseMirror-selectednode {
          outline: 2px solid #f5b82e;
          border-radius: 4px;
        }

        .pde-footer {
          display: flex;
          flex-wrap: wrap;
          justify-content: space-between;
          gap: 8px;
          padding: 9px 12px;
          border-top: 1px solid #e5e7eb;
          background: #f9fafb;
          color: #6b7280;
          font-size: 11px;
        }

        .pde-loading {
          padding: 20px;
          color: #6b7280;
        }

        @media (max-width: 640px) {
          .pde-toolbar {
            gap: 5px;
            padding: 8px;
          }

          .pde-toolbar-divider {
            display: none;
          }

          .pde-editor-area {
            padding: 12px;
          }

          .pde-color-group {
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}