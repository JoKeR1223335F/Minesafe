import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GasThresholdSettings } from './gas-threshold-settings';

describe('GasThresholdSettings', () => {
  let component: GasThresholdSettings;
  let fixture: ComponentFixture<GasThresholdSettings>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GasThresholdSettings],
    }).compileComponents();

    fixture = TestBed.createComponent(GasThresholdSettings);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
