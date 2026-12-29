import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { SectionNavigationService } from './section-navigation.service';

@Component({ template: '' })
class RenderHost {}

describe('SectionNavigationService', () => {
  const originalUrl = window.location.href;

  afterEach(() => {
    TestBed.resetTestingModule();
    window.history.replaceState(null, '', originalUrl);
  });

  it('keeps direct links still and mirrors navigation based on section order', () => {
    window.history.replaceState(null, '', '#sobre-mi');
    const navigation = TestBed.inject(SectionNavigationService);

    expect(navigation.activeSection()).toBe('inicio');
    TestBed.createComponent(RenderHost).detectChanges();
    expect(navigation.activeSection()).toBe('sobre-mi');
    expect(navigation.transitionDirection()).toBe(0);

    navigation.setSection('proyectos');
    expect(navigation.transitionDirection()).toBe(1);

    navigation.setSection('inicio');
    expect(navigation.transitionDirection()).toBe(-1);

    navigation.setSection('inicio');
    expect(navigation.transitionDirection()).toBe(0);

    window.history.replaceState(null, '', '#proyecto-dossier');
    window.dispatchEvent(new Event('hashchange'));
    expect(navigation.activeSection()).toBe('proyectos');
    expect(navigation.activeProjectSlug()).toBe('dossier');
    expect(navigation.transitionDirection()).toBe(1);
  });
});
