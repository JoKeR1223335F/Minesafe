import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EnvironmentFilters } from './environment-filters';

describe('EnvironmentFilters', () => {
  let component: EnvironmentFilters;
  let fixture: ComponentFixture<EnvironmentFilters>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnvironmentFilters],
    }).compileComponents();

    fixture = TestBed.createComponent(EnvironmentFilters);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
