import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EnvironmentMetrics } from './environment-metrics';

describe('EnvironmentMetrics', () => {
  let component: EnvironmentMetrics;
  let fixture: ComponentFixture<EnvironmentMetrics>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnvironmentMetrics],
    }).compileComponents();

    fixture = TestBed.createComponent(EnvironmentMetrics);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
