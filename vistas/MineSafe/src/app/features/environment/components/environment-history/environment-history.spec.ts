import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EnvironmentHistory } from './environment-history';

describe('EnvironmentHistory', () => {
  let component: EnvironmentHistory;
  let fixture: ComponentFixture<EnvironmentHistory>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EnvironmentHistory],
    }).compileComponents();

    fixture = TestBed.createComponent(EnvironmentHistory);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
