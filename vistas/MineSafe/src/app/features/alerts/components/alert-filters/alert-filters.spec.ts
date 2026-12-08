import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AlertFilters } from './alert-filters';

describe('AlertFilters', () => {
  let component: AlertFilters;
  let fixture: ComponentFixture<AlertFilters>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AlertFilters],
    }).compileComponents();

    fixture = TestBed.createComponent(AlertFilters);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
