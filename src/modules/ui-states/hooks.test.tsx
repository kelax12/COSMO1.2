// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { usePriorityRange, useColorSettings } from './hooks';
import { PRIORITY_RANGE_KEY, DEFAULT_COLOR_SETTINGS } from './constants';

beforeEach(() => {
  localStorage.clear();
});

describe('usePriorityRange', () => {
  it('updates and persists the range', () => {
    const { result } = renderHook(() => usePriorityRange());
    act(() => {
      result.current.setPriorityRange([2, 4]);
    });
    expect(result.current.priorityRange).toEqual([2, 4]);
    expect(JSON.parse(localStorage.getItem(PRIORITY_RANGE_KEY) as string)).toEqual([2, 4]);
  });
});

describe('useColorSettings', () => {
  it('exposes the static color settings record', () => {
    const { result } = renderHook(() => useColorSettings());
    expect(result.current.colorSettings).toEqual(DEFAULT_COLOR_SETTINGS);
  });
});
