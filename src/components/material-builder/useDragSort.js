'use client';

import { useState } from 'react';

/**
 * Small HTML5 drag & drop helper for vertical lists.
 * Drag starts from a handle (handleProps) and the whole row is the drop target (itemProps).
 */
export default function useDragSort(onMove) {
  const [dragIndex, setDragIndex] = useState(null);
  const [overIndex, setOverIndex] = useState(null);

  function reset() {
    setDragIndex(null);
    setOverIndex(null);
  }

  function handleProps(index) {
    return {
      draggable: true,
      onDragStart: (event) => {
        event.stopPropagation();
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(index));
        const row = event.currentTarget.closest('[data-drag-item]');
        if (row) event.dataTransfer.setDragImage(row, 24, 20);
        setDragIndex(index);
      },
      onDragEnd: reset,
    };
  }

  function itemProps(index) {
    return {
      'data-drag-item': true,
      onDragOver: (event) => {
        if (dragIndex === null) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        if (overIndex !== index) setOverIndex(index);
      },
      onDrop: (event) => {
        if (dragIndex === null) return;
        event.preventDefault();
        if (dragIndex !== index) onMove(dragIndex, index);
        reset();
      },
    };
  }

  function itemClass(index) {
    if (dragIndex === null) return '';
    if (dragIndex === index) return 'is-dragging';
    if (overIndex === index) return dragIndex < index ? 'drop-after' : 'drop-before';
    return '';
  }

  return { handleProps, itemProps, itemClass, dragging: dragIndex !== null };
}
